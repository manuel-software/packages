import {
  boardFromTemplate,
  createBoardStore,
  createRegistry,
  defineWidget,
  memoryStorage,
  type BoardStorage,
  type BoardStoreOptions,
  type Template,
} from "@manuel-software/widget-layouts";

export const registry = createRegistry([
  defineWidget({ type: "chart", title: "Chart", defaultSize: { w: 6, h: 4 }, defaults: { metric: "revenue" } }),
  defineWidget({ type: "notes", title: "Notes", defaultSize: { w: 4, h: 2 }, defaults: { text: "" } }),
]);

export const report: Template = {
  id: "report",
  name: "Report",
  widgets: [
    { key: "main", type: "chart" },
    { key: "memo", type: "notes" },
  ],
  layouts: {
    lg: [
      { key: "main", x: 0, y: 0, w: 8, h: 6 },
      { key: "memo", x: 8, y: 0, w: 4, h: 3 },
    ],
  },
};

export const board = (id: string) => boardFromTemplate(report, registry, { id });

export const makeStore = (storage: BoardStorage = memoryStorage(), more: Partial<BoardStoreOptions> = {}) =>
  createBoardStore({ storage, registry, autosaveMs: 10_000, ...more });

/** happy-dom has no layout engine: tests say how big things are and fire the observers themselves. */
export function fakeResizeObserver() {
  const callbacks = new Map<Element, () => void>();
  class Fake {
    #seen = new Set<Element>();
    #callback: ResizeObserverCallback;
    constructor(callback: ResizeObserverCallback) {
      this.#callback = callback;
    }
    observe(element: Element) {
      this.#seen.add(element);
      callbacks.set(element, () => this.#callback([], this as unknown as ResizeObserver));
    }
    unobserve() {}
    disconnect() {
      for (const element of this.#seen) callbacks.delete(element);
    }
  }
  return { Fake: Fake as unknown as typeof ResizeObserver, fire: (element: Element) => callbacks.get(element)?.(), observed: callbacks };
}
