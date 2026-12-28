import { describe, expect, it } from "vitest";
import {
  BoardFormatError,
  boardFromTemplate,
  httpCollection,
  localStorageCollection,
  memoryCollection,
  parseTemplate,
  parseWidgetTemplate,
  ConflictError,
  httpStorage,
  localStorageAdapter,
  memoryStorage,
  parseBoard,
  type BoardStorage,
  type Collection,
  type WidgetTemplate,
  type StringStore,
} from "../src/index.js";
import { chainHandlers, createBoardHandler, createCollectionHandler } from "../src/server.js";
import { counterIds, fixedNow, registry, report } from "./fixtures.js";

class MapStore implements StringStore {
  map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
}

const board = () => boardFromTemplate(report, registry(), { newId: counterIds(), now: fixedNow, id: "home" });

function contract(name: string, make: () => BoardStorage) {
  describe(`${name} storage`, () => {
    it("saves, lists, loads and removes", async () => {
      const storage = make();
      expect(await storage.load("home")).toBeNull();
      const saved = await storage.save(board());
      expect(saved.revision).toBe(1);
      expect(await storage.list()).toEqual([{ id: "home", name: "Monthly report", revision: 1, updatedAt: "2026-12-28T12:00:00.000Z" }]);
      expect(await storage.load("home")).toEqual(saved);
      await storage.remove("home");
      expect(await storage.load("home")).toBeNull();
      expect(await storage.list()).toEqual([]);
    });

    it("refuses a write based on an old revision", async () => {
      const storage = make();
      const first = await storage.save(board());
      const second = await storage.save({ ...first, name: "Mine" });
      expect(second.revision).toBe(2);
      const stale = storage.save({ ...first, name: "Theirs" });
      await expect(stale).rejects.toBeInstanceOf(ConflictError);
      await stale.catch((error: ConflictError) => expect(error.current.name).toBe("Mine"));
    });

    it("hands out copies, not live objects", async () => {
      const storage = make();
      const saved = await storage.save(board());
      saved.name = "changed";
      expect((await storage.load("home"))!.name).toBe("Monthly report");
    });
  });
}

contract("memory", () => memoryStorage());
contract("localStorage", () => localStorageAdapter({ store: new MapStore() }));
contract("http", () => {
  const handler = createBoardHandler({ storage: memoryStorage(), basePath: "/api" });
  return httpStorage({ baseUrl: "https://example.test/api/", fetch: (input, init) => handler(new Request(input, init)) });
});

describe("localStorage adapter", () => {
  it("skips broken entries and other prefixes", async () => {
    const store = new MapStore();
    store.setItem("widget-layouts:board:bad", "{not json");
    store.setItem("other:board:x", "{}");
    const storage = localStorageAdapter({ store });
    await storage.save(board());
    expect((await storage.list()).map((entry) => entry.id)).toEqual(["home"]);
  });
});

describe("http adapter", () => {
  it("sends the app's headers and encodes ids", async () => {
    const seen: Request[] = [];
    const handler = createBoardHandler({ storage: memoryStorage() });
    const storage = httpStorage({
      baseUrl: "https://example.test",
      headers: async () => ({ authorization: "Bearer t" }),
      fetch: async (input, init) => {
        const request = new Request(input, init);
        seen.push(request.clone());
        return handler(request);
      },
    });
    expect(await storage.load("a/b c")).toBeNull();
    expect(seen[0]!.url).toBe("https://example.test/boards/a%2Fb%20c");
    expect(seen[0]!.headers.get("authorization")).toBe("Bearer t");
  });
});

describe("board handler", () => {
  const handler = createBoardHandler({ storage: memoryStorage(), maxBytes: 4096 });
  const put = (id: string, body: string) => handler(new Request(`https://x.test/boards/${id}`, { method: "PUT", body }));

  it("rejects bad bodies, mismatched ids and big boards", async () => {
    expect((await put("home", "nope")).status).toBe(400);
    expect((await put("home", JSON.stringify({ schemaVersion: 1 }))).status).toBe(400);
    expect((await put("other", JSON.stringify(board()))).status).toBe(400);
    expect((await put("home", JSON.stringify({ ...board(), name: "x".repeat(5000) }))).status).toBe(413);
    expect((await put("home", JSON.stringify(board()))).status).toBe(200);
  });

  it("answers 404 and 405 outside the routes", async () => {
    expect((await handler(new Request("https://x.test/elsewhere"))).status).toBe(404);
    expect((await handler(new Request("https://x.test/boards", { method: "POST" }))).status).toBe(405);
    expect((await handler(new Request("https://x.test/boards/a/b"))).status).toBe(404);
  });
});

describe("parseBoard", () => {
  it("drops widgets the app no longer has", () => {
    const raw = JSON.parse(JSON.stringify(board()));
    raw.widgets.old = { type: "retired", config: {} };
    raw.layouts.lg.push({ i: "old", x: 0, y: 20, w: 1, h: 1 });
    const parsed = parseBoard(raw, { registry: registry() });
    expect(parsed.widgets.old).toBeUndefined();
    expect(parsed.layouts.lg!.some((item) => item.i === "old")).toBe(false);
  });

  it("fills in new defaults for old settings", () => {
    const raw = JSON.parse(JSON.stringify(board()));
    raw.widgets.id1.config = { metric: "orders" };
    expect(parseBoard(raw, { registry: registry() }).widgets.id1!.config).toEqual({ metric: "orders", period: "month" });
  });

  it("runs migrations and refuses newer versions", () => {
    const { schemaVersion: _v, ...rest } = board();
    const old = { ...rest, schemaVersion: 0, title: rest.name, name: undefined };
    const migrated = parseBoard(old, { migrations: { 0: ({ title, ...b }) => ({ ...b, name: title }) } });
    expect(migrated.name).toBe("Monthly report");
    expect(() => parseBoard({ ...board(), schemaVersion: 99 })).toThrow(BoardFormatError);
    expect(() => parseBoard({ ...board(), layouts: { lg: [{ i: "id1", x: "0" }] } })).toThrow(/whole-number x/);
  });
});

describe("collections", () => {
  const widgetTemplate: WidgetTemplate = { id: "t1", type: "chart", name: "Daily", config: { period: "day" }, updatedAt: "2026-12-28T12:00:00.000Z" };

  async function roundTrip(collection: Collection<WidgetTemplate>) {
    expect(await collection.get("t1")).toBeNull();
    await collection.put(widgetTemplate);
    expect(await collection.list()).toEqual([widgetTemplate]);
    expect(await collection.get("t1")).toEqual(widgetTemplate);
    await collection.remove("t1");
    expect(await collection.list()).toEqual([]);
  }

  it("work in memory, localStorage and over HTTP", async () => {
    await roundTrip(memoryCollection<WidgetTemplate>());
    await roundTrip(localStorageCollection({ name: "widget-templates", parse: parseWidgetTemplate, store: new MapStore() }));
    const handler = chainHandlers(
      createBoardHandler({ storage: memoryStorage(), basePath: "/api" }),
      createCollectionHandler({ path: "widget-templates", basePath: "/api", collection: memoryCollection(), parse: parseWidgetTemplate }),
    );
    await roundTrip(
      httpCollection({ baseUrl: "https://x.test/api", path: "widget-templates", parse: parseWidgetTemplate, fetch: (i, init) => handler(new Request(i, init)) }),
    );
  });

  it("refuse items that do not parse", async () => {
    const handler = createCollectionHandler({ path: "templates", collection: memoryCollection(), parse: parseTemplate });
    const put = (body: unknown) => handler(new Request("https://x.test/templates/a", { method: "PUT", body: JSON.stringify(body) }));
    expect((await put({ id: "a", name: "A", widgets: [], layouts: { lg: [{ key: "k", x: "1" }] } })).status).toBe(400);
    expect((await put({ id: "a", name: "A", widgets: [{ key: "k", type: "chart" }], layouts: { lg: [{ key: "k", x: 0, y: 0, w: 2, h: 2 }] } })).status).toBe(200);
    expect(parseTemplate(report)).toEqual(report);
  });
});

describe("watching localStorage", () => {
  it("passes on other tabs' saves of the same board", async () => {
    type Listener = (event: { key: string | null; newValue: string | null }) => void;
    const listeners = new Set<Listener>();
    const events = { addEventListener: (_: "storage", l: Listener) => listeners.add(l), removeEventListener: (_: "storage", l: Listener) => listeners.delete(l) };
    const storage = localStorageAdapter({ store: new MapStore(), events });
    const seen: (string | null)[] = [];
    const stop = storage.watch!("home", (board) => seen.push(board?.name ?? null));
    const send = (key: string, value: string | null) => listeners.forEach((l) => l({ key, newValue: value }));
    send("widget-layouts:board:home", JSON.stringify({ ...board(), name: "Other tab" }));
    send("widget-layouts:board:else", JSON.stringify(board()));
    send("widget-layouts:board:home", "{broken");
    send("widget-layouts:board:home", null);
    stop();
    expect(listeners.size).toBe(0);
    expect(seen).toEqual(["Other tab", null]);
  });
});
