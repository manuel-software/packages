import {
  addWidget,
  removeWidget,
  renameBoard,
  setLayout,
  updateWidget,
  type AddWidgetInput,
  type BoardOptions,
} from "./board.js";
import type { WidgetRegistry } from "./registry.js";
import { ConflictError, type BoardStorage } from "./storage.js";
import { boardFromTemplate, resetToTemplate, type Template } from "./templates.js";
import type { Board, Layout, WidgetConfig, WidgetInstance } from "./types.js";

/**
 * One open board with autosave. Framework-free: subscribe from React (`useSyncExternalStore`),
 * Vue (a `shallowRef` updated in the listener), Svelte or plain DOM.
 */

export type SaveStatus = "idle" | "loading" | "dirty" | "saving" | "saved" | "conflict" | "error";

export interface BoardState {
  board: Board | null;
  status: SaveStatus;
  error?: unknown;
  /** The stored board when a save hit a conflict, so the user can choose. */
  theirs?: Board;
}

export interface BoardStoreOptions extends BoardOptions {
  storage: BoardStorage;
  registry: WidgetRegistry;
  /** Wait this long after the last change before saving. 0 saves on every change. Defaults to 500 ms. */
  autosaveMs?: number;
  /** Follow saves made elsewhere when the storage can watch. Defaults to true. */
  live?: boolean;
}

export interface BoardStore {
  getState(): BoardState;
  subscribe(listener: (state: BoardState) => void): () => void;
  /** Open a stored board. Returns null when it does not exist. */
  load(id: string): Promise<Board | null>;
  /** Open a board you already have (new or from elsewhere); it is saved on the next change or `flush`. */
  open(board: Board): void;
  createFromTemplate(template: Template, meta?: { id?: string; name?: string }): Board;
  setLayout(breakpoint: string, layout: Layout): void;
  addWidget(input: AddWidgetInput): WidgetInstance;
  removeWidget(id: string): void;
  updateWidget(id: string, change: { config?: WidgetConfig; title?: string | null }): void;
  rename(name: string): void;
  reset(template: Template): void;
  /** Any change of your own, as a pure function of the board. */
  update(change: (board: Board) => Board): void;
  /** After a conflict: keep the local board (overwrite theirs) or take theirs. */
  resolveConflict(keep: "mine" | "theirs"): Promise<void>;
  /** Save now if anything is waiting. */
  flush(): Promise<void>;
  /** Stop timers. Call `flush` first if the last change matters. */
  dispose(): void;
}

export function createBoardStore(options: BoardStoreOptions): BoardStore {
  const { storage, registry } = options;
  const wait = options.autosaveMs ?? 500;
  const listeners = new Set<(state: BoardState) => void>();
  let state: BoardState = { board: null, status: "idle" };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let saving: Promise<void> | undefined;
  let dirty = false;
  let unwatch: (() => void) | undefined;
  /** The revision our own save in flight will get, so its echo is not taken for someone else's. */
  let ownRevision: number | undefined;

  /** Another tab or device saved: take it if we have nothing unsaved, else it is a conflict. */
  const onRemote = (remote: Board | null) => {
    const local = state.board;
    if (!local || !remote || remote.id !== local.id || remote.revision <= local.revision) return;
    if (remote.revision === ownRevision) return;
    if (dirty || state.status === "saving") set({ status: "conflict", theirs: remote });
    else set({ board: remote, status: "saved" });
  };

  const watch = (id: string) => {
    unwatch?.();
    unwatch = options.live === false ? undefined : storage.watch?.(id, onRemote);
  };

  const set = (next: Partial<BoardState>) => {
    state = { ...state, ...next };
    for (const listener of listeners) listener(state);
  };

  const current = (): Board => {
    if (!state.board) throw new Error("No board is open");
    return state.board;
  };

  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void store.flush(), wait);
  };

  const change = (next: Board) => {
    dirty = true;
    // During a conflict, keep editing locally but hold saves until the user picks a side.
    if (state.status === "conflict") return set({ board: next });
    set({ board: next, status: "dirty", error: undefined });
    schedule();
  };

  async function saveOnce(): Promise<void> {
    const board = current();
    dirty = false;
    set({ status: "saving" });
    ownRevision = board.revision + 1;
    try {
      const saved = await storage.save(board);
      // Keep edits made while the request was out; take the new revision.
      const latest = state.board && state.board.id === saved.id ? { ...state.board, revision: saved.revision } : saved;
      set({ board: latest, status: dirty ? "dirty" : "saved" });
      if (dirty) schedule();
    } catch (error) {
      dirty = true;
      if (error instanceof ConflictError) set({ status: "conflict", theirs: error.current });
      else set({ status: "error", error });
    }
  }

  const store: BoardStore = {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async load(id) {
      if (timer) clearTimeout(timer);
      dirty = false;
      set({ board: null, status: "loading", error: undefined, theirs: undefined });
      try {
        const board = await storage.load(id);
        set({ board, status: board ? "saved" : "idle" });
        if (board) watch(board.id);
        return board;
      } catch (error) {
        set({ status: "error", error });
        throw error;
      }
    },
    open(board) {
      if (timer) clearTimeout(timer);
      dirty = true;
      set({ board, status: "dirty", error: undefined, theirs: undefined });
      watch(board.id);
    },
    createFromTemplate(template, meta = {}) {
      const board = boardFromTemplate(template, registry, { ...options, ...meta });
      store.open(board);
      schedule();
      return board;
    },
    setLayout: (breakpoint, layout) => change(setLayout(current(), breakpoint, layout, options)),
    addWidget(input) {
      const result = addWidget(current(), registry, input, options);
      change(result.board);
      return result.widget;
    },
    removeWidget: (id) => change(removeWidget(current(), id, options)),
    updateWidget: (id, edit) => change(updateWidget(current(), registry, id, edit, options)),
    rename: (name) => change(renameBoard(current(), name, options)),
    reset: (template) => change(resetToTemplate(current(), template, registry, options)),
    update: (edit) => change(edit(current())),
    async resolveConflict(keep) {
      const theirs = state.theirs;
      if (state.status !== "conflict" || !theirs) return;
      if (keep === "theirs") {
        dirty = false;
        set({ board: theirs, status: "saved", theirs: undefined });
        return;
      }
      set({ board: { ...current(), revision: theirs.revision }, status: "dirty", theirs: undefined });
      await store.flush();
    },
    async flush() {
      if (timer) clearTimeout(timer);
      timer = undefined;
      if (saving) await saving;
      if (!dirty || !state.board || state.status === "conflict") return;
      saving = saveOnce().finally(() => {
        saving = undefined;
      });
      await saving;
    },
    dispose() {
      if (timer) clearTimeout(timer);
      unwatch?.();
      listeners.clear();
    },
  };
  return store;
}
