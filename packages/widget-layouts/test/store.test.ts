import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { boardFromTemplate, createBoardStore, memoryStorage, type BoardState } from "../src/index.js";
import { counterIds, fixedNow, registry, trading } from "./fixtures.js";

const setup = (live = true) => {
  const storage = memoryStorage();
  const store = createBoardStore({ storage, registry: registry(), newId: counterIds(), now: fixedNow, autosaveMs: 200, live });
  const states: BoardState["status"][] = [];
  store.subscribe((state) => states.push(state.status));
  return { storage, store, states };
};

describe("board store", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("autosaves once after a burst of changes", async () => {
    const { storage, store, states } = setup();
    const save = vi.spyOn(storage, "save");
    store.createFromTemplate(trading, { id: "desk" });
    store.rename("A");
    store.rename("B");
    store.addWidget({ type: "notes", id: "n" });
    await vi.advanceTimersByTimeAsync(250);
    expect(save).toHaveBeenCalledTimes(1);
    expect(store.getState()).toMatchObject({ status: "saved", board: { name: "B", revision: 1 } });
    expect(states.at(-1)).toBe("saved");
    expect((await storage.load("desk"))!.widgets.n).toBeDefined();
  });

  it("loads a stored board and keeps saving on top of it", async () => {
    const { storage, store } = setup();
    await storage.save(boardFromTemplate(trading, registry(), { id: "desk", newId: counterIds() }));
    expect(await store.load("missing")).toBeNull();
    await store.load("desk");
    store.removeWidget("id1");
    await store.flush();
    expect((await storage.load("desk"))!.revision).toBe(2);
  });

  it("stops on a conflict until the user picks a side", async () => {
    const { storage, store } = setup(false);
    store.createFromTemplate(trading, { id: "desk" });
    await store.flush();
    const other = (await storage.load("desk"))!;
    await storage.save({ ...other, name: "From another tab" });

    store.rename("Mine");
    await store.flush();
    expect(store.getState()).toMatchObject({ status: "conflict", theirs: { name: "From another tab" } });

    store.rename("Mine again");
    await vi.advanceTimersByTimeAsync(500);
    expect(store.getState().status).toBe("conflict");

    await store.resolveConflict("mine");
    expect(store.getState()).toMatchObject({ status: "saved", board: { name: "Mine again", revision: 3 } });
    expect((await storage.load("desk"))!.name).toBe("Mine again");
  });

  it("can take the other side of a conflict", async () => {
    const { storage, store } = setup(false);
    store.createFromTemplate(trading, { id: "desk" });
    await store.flush();
    await storage.save({ ...(await storage.load("desk"))!, name: "Theirs" });
    store.rename("Mine");
    await store.flush();
    await store.resolveConflict("theirs");
    expect(store.getState()).toMatchObject({ status: "saved", board: { name: "Theirs", revision: 2 } });
  });

  it("reports storage errors and retries on the next change", async () => {
    const { storage, store } = setup();
    const save = vi.spyOn(storage, "save").mockRejectedValueOnce(new Error("offline"));
    store.createFromTemplate(trading, { id: "desk" });
    await store.flush();
    expect(store.getState().status).toBe("error");
    store.rename("Again");
    await vi.advanceTimersByTimeAsync(250);
    expect(save).toHaveBeenCalledTimes(2);
    expect(store.getState().status).toBe("saved");
  });

  it("keeps edits made while a save is in flight", async () => {
    const { store } = setup();
    store.createFromTemplate(trading, { id: "desk" });
    const pending = store.flush();
    store.rename("During");
    await pending;
    expect(store.getState()).toMatchObject({ status: "dirty", board: { name: "During", revision: 1 } });
    await store.flush();
    expect(store.getState()).toMatchObject({ status: "saved", board: { revision: 2 } });
  });

  it("follows saves from another tab when nothing is unsaved", async () => {
    const { storage, store } = setup();
    store.createFromTemplate(trading, { id: "desk" });
    await store.flush();
    expect(store.getState().status).toBe("saved");
    await storage.save({ ...(await storage.load("desk"))!, name: "Other tab" });
    expect(store.getState()).toMatchObject({ status: "saved", board: { name: "Other tab", revision: 2 } });
  });

  it("turns a save from another tab into a conflict while edits wait", async () => {
    const { storage, store } = setup();
    store.createFromTemplate(trading, { id: "desk" });
    await store.flush();
    store.rename("Mine");
    await storage.save({ ...(await storage.load("desk"))!, name: "Other tab" });
    expect(store.getState()).toMatchObject({ status: "conflict", board: { name: "Mine" }, theirs: { name: "Other tab" } });
    await store.resolveConflict("mine");
    expect((await storage.load("desk"))!).toMatchObject({ name: "Mine", revision: 3 });
  });

  it("does not mistake its own saves for someone else's", async () => {
    const { store } = setup();
    store.createFromTemplate(trading, { id: "desk" });
    await store.flush();
    store.rename("Again");
    await store.flush();
    expect(store.getState()).toMatchObject({ status: "saved", board: { revision: 2 } });
  });
});
