import { Activity, StrictMode, type ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { layoutFor, memoryStorage, type BoardStorage, type Layout } from "@manuel-software/widget-layouts";
import {
  useBoard,
  useBoardLayout,
  useBoardStore,
  useElementWidth,
  useOpenBoard,
  useVisibleWidgets,
  useWidget,
} from "../src/index.js";
import { board, fakeResizeObserver, makeStore, registry, report } from "./setup.js";

const strict = ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>;
let resize: ReturnType<typeof fakeResizeObserver>;

beforeEach(() => {
  resize = fakeResizeObserver();
  vi.stubGlobal("ResizeObserver", resize.Fake);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useBoard and useWidget", () => {
  it("follow the store", () => {
    const store = makeStore();
    const { result } = renderHook(() => useBoard(store), { wrapper: strict });
    expect(result.current).toMatchObject({ board: null, status: "idle" });

    act(() => store.open(board("a")));
    act(() => store.rename("Renamed"));
    expect(result.current.board?.name).toBe("Renamed");
  });

  it("redraws a widget only when that widget changes", () => {
    const store = makeStore();
    store.open(board("a"));
    const [first, second] = Object.keys(store.getState().board!.widgets);
    let renders = 0;
    const { result } = renderHook(() => {
      renders++;
      return useWidget(store, first!);
    });

    act(() => store.updateWidget(second!, { title: "Other" }));
    expect(renders).toBe(1);
    act(() => store.updateWidget(first!, { title: "Mine" }));
    expect(renders).toBe(2);
    expect(result.current?.title).toBe("Mine");
    act(() => store.removeWidget(first!));
    expect(result.current).toBeUndefined();
  });

  it("render on a server", () => {
    const store = makeStore();
    store.open(board("a"));
    const Name = () => <p>{useBoard(store).board?.name}</p>;
    expect(renderToString(<Name />)).toBe("<p>Report</p>");
  });
});

describe("useOpenBoard", () => {
  it("loads a stored board once, Strict Mode included", async () => {
    const storage = memoryStorage();
    await storage.save(board("home"));
    const load = vi.spyOn(storage, "load");
    const { result } = renderHook(() => useOpenBoard(makeStoreOnce(storage), "home"), { wrapper: strict });

    await waitFor(() => expect(result.current.status).toBe("saved"));
    expect(result.current.board?.id).toBe("home");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("starts from the template when nothing is stored", async () => {
    const store = makeStore();
    const { result } = renderHook(() => useOpenBoard(store, "home", { template: { ...report } }), { wrapper: strict });
    await waitFor(() => expect(result.current.board).not.toBeNull());
    expect(result.current.board).toMatchObject({ id: "home", templateId: "report" });
  });

  it("stays empty when nothing is stored and there is no template", async () => {
    const storage = memoryStorage();
    const load = vi.spyOn(storage, "load");
    const store = makeStore(storage);
    const { result } = renderHook(() => useOpenBoard(store, "missing"));
    expect(result.current).toMatchObject({ status: "idle", ready: false });
    await waitFor(() => expect(result.current).toMatchObject({ status: "idle", ready: true }));
    expect(load).toHaveBeenCalledTimes(1);
    expect(result.current.board).toBeNull();
  });

  it("reports a failed load instead of throwing", async () => {
    const storage: BoardStorage = { ...memoryStorage(), load: () => Promise.reject(new Error("offline")) };
    const store = makeStore(storage);
    const { result } = renderHook(() => useOpenBoard(store, "home", { template: report }));
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.board).toBeNull();
  });

  it("saves the last edit before switching boards", async () => {
    const storage = memoryStorage();
    await storage.save(board("a"));
    await storage.save(board("b"));
    const store = makeStore(storage);
    const { result, rerender } = renderHook(({ id }) => useOpenBoard(store, id), { initialProps: { id: "a" } });
    await waitFor(() => expect(result.current.board?.id).toBe("a"));

    act(() => store.rename("Edited"));
    rerender({ id: "b" });
    await waitFor(() => expect(result.current.board?.id).toBe("b"));
    expect((await storage.load("a"))?.name).toBe("Edited");
  });

  it("holds the next board until an edit that failed to save is saved", async () => {
    const inner = memoryStorage();
    await inner.save(board("a"));
    await inner.save(board("b"));
    let online = false;
    const save = async (b: Parameters<BoardStorage["save"]>[0]) => {
      if (!online) throw new Error("offline");
      return inner.save(b);
    };
    const store = makeStore({ ...inner, save });
    const { result, rerender } = renderHook(({ id }) => useOpenBoard(store, id), { initialProps: { id: "a" } });
    await waitFor(() => expect(result.current.board?.id).toBe("a"));

    act(() => store.rename("Edited"));
    rerender({ id: "b" });
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current).toMatchObject({ ready: false, board: { id: "a", name: "Edited" } });

    online = true;
    await act(() => store.flush());
    await waitFor(() => expect(result.current).toMatchObject({ ready: true, board: { id: "b" } }));
    expect((await inner.load("a"))?.name).toBe("Edited");
  });

  it("ends on the last board asked for, however slow the first one is", async () => {
    const inner = memoryStorage();
    await inner.save(board("slow"));
    await inner.save(board("fast"));
    let release = () => {};
    const gate = new Promise<void>((done) => (release = done));
    const load = vi.fn(async (id: string) => {
      if (id === "slow") await gate;
      return inner.load(id);
    });
    const store = makeStore({ ...inner, load });
    const { result, rerender } = renderHook(({ id }) => useOpenBoard(store, id), { initialProps: { id: "slow" } });
    await waitFor(() => expect(load).toHaveBeenCalledWith("slow"));
    rerender({ id: "fast" });
    await act(async () => release());
    await waitFor(() => expect(result.current.board?.id).toBe("fast"));
    expect(store.getState().status).toBe("saved");
  });

  it("saves the last edit when the component goes away or the page is hidden", async () => {
    const storage = memoryStorage();
    await storage.save(board("home"));
    const store = makeStore(storage);
    const { result, unmount } = renderHook(() => useOpenBoard(store, "home"));
    await waitFor(() => expect(result.current.status).toBe("saved"));

    act(() => store.rename("Hidden"));
    await act(async () => void window.dispatchEvent(new Event("pagehide")));
    expect((await storage.load("home"))?.name).toBe("Hidden");

    act(() => store.rename("Gone"));
    unmount();
    await waitFor(async () => expect((await storage.load("home"))?.name).toBe("Gone"));
  });

  it("keeps edits that could not be saved when it opens the same board again", async () => {
    const inner = memoryStorage();
    await inner.save(board("home"));
    const store = makeStore({ ...inner, save: () => Promise.reject(new Error("offline")) });
    const first = renderHook(() => useOpenBoard(store, "home"));
    await waitFor(() => expect(first.result.current.status).toBe("saved"));
    act(() => store.rename("Unsaved"));
    first.unmount();
    const second = renderHook(() => useOpenBoard(store, "home"));
    await act(async () => void (await new Promise((done) => setTimeout(done, 5))));
    expect(second.result.current.board?.name).toBe("Unsaved");
  });
});

describe("useBoardStore", () => {
  it("makes one store and lets go of it when the component goes away", async () => {
    const inner = memoryStorage();
    await inner.save(board("home"));
    const unwatch = vi.fn();
    const storage: BoardStorage = { ...inner, watch: () => unwatch };
    const { result, rerender, unmount } = renderHook(
      () => {
        const store = useBoardStore(() => ({ storage, registry }));
        return { store, state: useOpenBoard(store, "home") };
      },
      { wrapper: strict },
    );
    const { store } = result.current;
    await waitFor(() => expect(result.current.state.status).toBe("saved"));
    rerender();
    expect(result.current.store).toBe(store);
    expect(unwatch).not.toHaveBeenCalled();
    unmount();
    await waitFor(() => expect(unwatch).toHaveBeenCalledTimes(1));
  });
});

describe("useBoardStore in a hidden Activity", () => {
  it("watches again when it is shown again", async () => {
    const inner = memoryStorage();
    await inner.save(board("home"));
    const unwatch = vi.fn();
    const watch = vi.fn(() => unwatch);
    const Screen = () => {
      const store = useBoardStore(() => ({ storage: { ...inner, watch }, registry }));
      return <p>{useOpenBoard(store, "home").board?.name}</p>;
    };
    const tree = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Screen />
      </Activity>
    );
    const { container, rerender } = render(tree("visible"));
    await waitFor(() => expect(container.textContent).toBe("Report"));

    rerender(tree("hidden"));
    await waitFor(() => expect(unwatch).toHaveBeenCalledTimes(1));
    const before = watch.mock.calls.length;
    rerender(tree("visible"));
    await waitFor(() => expect(watch.mock.calls.length).toBeGreaterThan(before));
    await waitFor(() => expect(container.textContent).toBe("Report"));
  });
});

describe("useBoardLayout", () => {
  const open = () => {
    const store = makeStore();
    store.open(board("a"));
    return store;
  };

  it("picks the breakpoint for the width and derives a phone layout", () => {
    const store = open();
    const { result, rerender } = renderHook(({ width }) => useBoardLayout(store, width), { initialProps: { width: 1300 } });
    expect(result.current).toMatchObject({ breakpoint: "lg", cols: 12 });
    rerender({ width: 320 });
    expect(result.current).toMatchObject({ breakpoint: "xxs", cols: 1 });
    expect(result.current.layout.every((item) => item.w === 1)).toBe(true);
  });

  it("keeps the same layout object until the layout changes", () => {
    const store = open();
    const { result } = renderHook(() => useBoardLayout(store, 320));
    const before = result.current;
    act(() => store.rename("Other"));
    expect(result.current.layout).toBe(before.layout);
    expect(result.current.setLayout).toBe(before.setLayout);
  });

  it("ignores a grid that only repeats what it was given", () => {
    const store = open();
    const spy = vi.spyOn(store, "setLayout");
    const { result } = renderHook(() => useBoardLayout(store, 320));
    const echo = [...result.current.layout].reverse().map((item) => ({ ...item, moved: false, static: false }));
    act(() => result.current.setLayout(echo));
    expect(spy).not.toHaveBeenCalled();
    expect(store.getState().board!.layouts.xxs).toBeUndefined();
  });

  it("saves a real change and keeps the size limits a grid leaves out", () => {
    const store = open();
    const id = Object.keys(store.getState().board!.widgets)[0]!;
    store.update((b) => ({
      ...b,
      layouts: { lg: b.layouts.lg!.map((item) => (item.i === id ? { ...item, minW: 3 } : item)) },
    }));
    const { result } = renderHook(() => useBoardLayout(store, 1300));
    const next: Layout = result.current.layout.map(({ i, x, y, w, h }) => ({ i, x, y, w: i === id ? 7 : w, h }));
    act(() => result.current.setLayout(next));
    expect(layoutFor(store.getState().board!, "lg").find((item) => item.i === id)).toMatchObject({ w: 7, minW: 3 });
  });

  it("leaves widgets the grid did not report where they were", () => {
    const store = open();
    const { result } = renderHook(() => useBoardLayout(store, 1300));
    const [first, second] = result.current.layout;
    act(() => result.current.setLayout([{ ...first!, h: 8 }, { i: "stranger", x: 0, y: 0, w: 1, h: 1 }]));
    expect(result.current.layout).toEqual([{ ...first, h: 8 }, second]);
  });

  it("is empty and harmless with no board open", () => {
    const store = makeStore();
    const { result } = renderHook(() => useBoardLayout(store, 1300));
    expect(result.current.layout).toEqual([]);
    expect(() => result.current.setLayout([])).not.toThrow();
  });
});

describe("useElementWidth", () => {
  it("is undefined until measured, then follows the element", () => {
    let width = 500;
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => width);
    const Box = () => {
      const [ref, measured] = useElementWidth();
      return <div ref={ref} data-testid="box">{String(measured)}</div>;
    };
    expect(renderToString(<Box />)).toContain("undefined");
    const { unmount } = render(<Box />, { wrapper: strict });
    const box = screen.getByTestId("box");
    expect(box.textContent).toBe("500");
    width = 900;
    act(() => resize.fire(box));
    expect(box.textContent).toBe("900");
    unmount();
    expect(resize.observed.size).toBe(0);
  });
});

describe("useVisibleWidgets", () => {
  const layout: Layout = [
    { i: "top", x: 0, y: 0, w: 1, h: 2 },
    { i: "far", x: 0, y: 40, w: 1, h: 2 },
  ];

  it("follows scrolling anywhere on the page and keeps its set when nothing changed", async () => {
    let top = 0;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ top }) as DOMRect);
    vi.stubGlobal("innerHeight", 600);
    const seen: ReadonlySet<string>[] = [];
    const Grid = () => {
      const [ref, visible] = useVisibleWidgets(layout, { rowHeight: 40, gap: 10 }, 0);
      seen.push(visible);
      return <div ref={ref}>{[...visible].join()}</div>;
    };
    const { container } = render(<Grid />);
    expect(container.textContent).toBe("top");

    const scroller = document.body.appendChild(document.createElement("div"));
    const renders = seen.length;
    top = -5;
    scroller.dispatchEvent(new Event("scroll"));
    await act(async () => void (await new Promise((done) => setTimeout(done, 40))));
    expect(seen.length).toBe(renders);

    top = -1900;
    scroller.dispatchEvent(new Event("scroll"));
    await waitFor(() => expect(container.textContent).toBe("far"));
    scroller.remove();
  });
});

const stores = new WeakMap<BoardStorage, ReturnType<typeof makeStore>>();
function makeStoreOnce(storage: BoardStorage) {
  if (!stores.has(storage)) stores.set(storage, makeStore(storage));
  return stores.get(storage)!;
}
