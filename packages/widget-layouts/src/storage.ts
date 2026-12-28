import { parseBoard, type ParseOptions } from "./parse.js";
import type { Board, BoardSummary } from "./types.js";

/**
 * Where boards live. Swap the adapter to move from the browser to a server without touching
 * the rest of the app. `save` takes the board with the revision it was loaded at and returns it
 * with the next revision; if someone saved in between, it throws `ConflictError`.
 */
export interface BoardStorage {
  list(): Promise<BoardSummary[]>;
  load(id: string): Promise<Board | null>;
  save(board: Board): Promise<Board>;
  remove(id: string): Promise<void>;
  /**
   * Optional: hear about saves made elsewhere (another tab, another device). The listener gets
   * the board as now stored, or null when it was removed. Returns a function that stops watching.
   */
  watch?(id: string, listener: (board: Board | null) => void): () => void;
}

/** Something that sends `storage` events: `window` in a browser. */
export interface StorageEventSource {
  addEventListener(type: "storage", listener: (event: { key: string | null; newValue: string | null }) => void): void;
  removeEventListener(type: "storage", listener: (event: { key: string | null; newValue: string | null }) => void): void;
}

export class ConflictError extends Error {
  readonly current: Board;
  constructor(current: Board) {
    super(`Board "${current.id}" changed elsewhere (now at revision ${current.revision})`);
    this.current = current;
    this.name = "ConflictError";
  }
}

export const summarise = ({ id, name, revision, updatedAt }: Board): BoardSummary => ({ id, name, revision, updatedAt });

/**
 * The revision check every adapter shares: `stored` is what is saved now, `board` the incoming write.
 * A board that is not stored yet is always accepted.
 */
export function nextRevision(stored: Board | null, board: Board): Board {
  if (stored && board.revision !== stored.revision) throw new ConflictError(stored);
  return { ...board, revision: (stored?.revision ?? 0) + 1 };
}

/** Synchronous string storage: `localStorage`, `sessionStorage`, or anything shaped like them. */
export interface StringStore {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LocalStorageOptions extends ParseOptions {
  /** Defaults to `globalThis.localStorage`. */
  store?: StringStore;
  /** Key prefix, so several apps can share one origin. Defaults to `widget-layouts`. */
  prefix?: string;
  /** Where other tabs' changes arrive. Defaults to `window` when there is one. */
  events?: StorageEventSource;
}

/** Boards in the browser, one key per board. Unreadable entries are skipped in `list`. */
export function localStorageAdapter(options: LocalStorageOptions = {}): BoardStorage {
  const prefix = `${options.prefix ?? "widget-layouts"}:board:`;
  const store = () => {
    const found = options.store ?? (globalThis as { localStorage?: StringStore }).localStorage;
    if (!found) throw new Error("No localStorage here; pass `store`");
    return found;
  };
  const read = (key: string): Board | null => {
    const text = store().getItem(key);
    return text === null ? null : parseBoard(JSON.parse(text), options);
  };

  return {
    async list() {
      const s = store();
      const out: BoardSummary[] = [];
      for (let index = 0; index < s.length; index++) {
        const key = s.key(index);
        if (!key?.startsWith(prefix)) continue;
        try {
          const board = read(key);
          if (board) out.push(summarise(board));
        } catch {
          // A broken entry should not hide the others.
        }
      }
      return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async load(id) {
      return read(prefix + id);
    },
    async save(board) {
      let stored: Board | null = null;
      try {
        stored = read(prefix + board.id);
      } catch {
        stored = null; // Overwrite an entry nobody can read.
      }
      const saved = nextRevision(stored, board);
      store().setItem(prefix + board.id, JSON.stringify(saved));
      return saved;
    },
    async remove(id) {
      store().removeItem(prefix + id);
    },
    watch(id, listener) {
      const source = options.events ?? (globalThis as { window?: StorageEventSource }).window;
      if (!source) return () => {};
      const onStorage = (event: { key: string | null; newValue: string | null }) => {
        if (event.key !== prefix + id) return;
        try {
          listener(event.newValue === null ? null : parseBoard(JSON.parse(event.newValue), options));
        } catch {
          // Ignore a write nobody can read.
        }
      };
      source.addEventListener("storage", onStorage);
      return () => source.removeEventListener("storage", onStorage);
    },
  };
}

/** Boards in memory: tests, demos, server-side rendering. Copies in and out, like real storage. */
export function memoryStorage(initial: Board[] = []): BoardStorage {
  const boards = new Map(initial.map((board) => [board.id, structuredClone(board)]));
  const watchers = new Map<string, Set<(board: Board | null) => void>>();
  const tell = (id: string, board: Board | null) => {
    for (const listener of watchers.get(id) ?? []) listener(board && structuredClone(board));
  };
  return {
    async list() {
      return [...boards.values()].map(summarise).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async load(id) {
      const board = boards.get(id);
      return board ? structuredClone(board) : null;
    },
    async save(board) {
      const saved = nextRevision(boards.get(board.id) ?? null, structuredClone(board));
      boards.set(board.id, saved);
      tell(board.id, saved);
      return structuredClone(saved);
    },
    async remove(id) {
      boards.delete(id);
      tell(id, null);
    },
    watch(id, listener) {
      const set = watchers.get(id) ?? new Set();
      set.add(listener);
      watchers.set(id, set);
      return () => set.delete(listener);
    },
  };
}

export interface HttpStorageOptions extends ParseOptions {
  /** Where the board routes live, for example `https://api.example.com/v1` or `/api`. */
  baseUrl: string;
  /** Defaults to the global `fetch`. */
  fetch?: typeof fetch;
  /** Extra headers on every request, such as an `Authorization` token. May be async. */
  headers?: () => HeadersInit | Promise<HeadersInit>;
}

export class HttpStorageError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "HttpStorageError";
  }
}

/**
 * Boards on any server that speaks this small REST contract (the `server` entry point has one):
 *
 * - `GET    /boards`      list of summaries
 * - `GET    /boards/:id`  a board, or 404
 * - `PUT    /boards/:id`  save; 200 with the saved board, or 409 with `{ current }`
 * - `DELETE /boards/:id`  204
 */
export function httpStorage(options: HttpStorageOptions): BoardStorage {
  const base = options.baseUrl.replace(/\/+$/, "");
  const url = (id?: string) => `${base}/boards${id === undefined ? "" : `/${encodeURIComponent(id)}`}`;

  async function request(method: string, target: string, body?: unknown): Promise<Response> {
    const run = options.fetch ?? globalThis.fetch;
    const headers = new Headers(await options.headers?.());
    headers.set("accept", "application/json");
    if (body !== undefined) headers.set("content-type", "application/json");
    return run(target, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  }

  async function failed(response: Response, action: string): Promise<never> {
    const detail = await response.text().catch(() => "");
    throw new HttpStorageError(response.status, `${action} failed: ${response.status} ${detail}`.trim());
  }

  return {
    async list() {
      const response = await request("GET", url());
      if (!response.ok) return failed(response, "Listing boards");
      return (await response.json()) as BoardSummary[];
    },
    async load(id) {
      const response = await request("GET", url(id));
      if (response.status === 404) return null;
      if (!response.ok) return failed(response, `Loading board "${id}"`);
      return parseBoard(await response.json(), options);
    },
    async save(board) {
      const response = await request("PUT", url(board.id), board);
      if (response.status === 409) {
        const { current } = (await response.json()) as { current: unknown };
        throw new ConflictError(parseBoard(current, options));
      }
      if (!response.ok) return failed(response, `Saving board "${board.id}"`);
      return parseBoard(await response.json(), options);
    },
    async remove(id) {
      const response = await request("DELETE", url(id));
      if (!response.ok && response.status !== 404) return failed(response, `Deleting board "${id}"`);
    },
  };
}
