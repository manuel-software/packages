import { BoardFormatError, parseBoard, type ParseOptions } from "./parse.js";
import type { Collection, Parser } from "./collections.js";
import { ConflictError, type BoardStorage } from "./storage.js";

/**
 * The server side of `httpStorage`, as a web-standard `(Request) => Response` handler.
 * It runs as is on Node 18+, Bun, Deno, Vercel and Cloudflare functions, Hono and similar.
 * Bring any `BoardStorage` (a database adapter of your own, or `memoryStorage` for a demo).
 */
export interface BoardHandlerOptions extends ParseOptions {
  storage: BoardStorage | ((request: Request) => BoardStorage | Promise<BoardStorage>);
  /** Path in front of `/boards`, for example `/api`. Defaults to none. */
  basePath?: string;
  /** Largest board body accepted, in bytes. Defaults to 256 KB. */
  maxBytes?: number;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/**
 * Answers the four board routes and returns 404 for anything else. Authentication is the app's job:
 * check the user before calling it, and pass `storage` as a function to give each user their own boards.
 */
export function createBoardHandler(options: BoardHandlerOptions): (request: Request) => Promise<Response> {
  const base = (options.basePath ?? "").replace(/\/+$/, "");
  const maxBytes = options.maxBytes ?? 256 * 1024;

  return async (request) => {
    const path = new URL(request.url).pathname;
    if (!path.startsWith(`${base}/boards`)) return json({ error: "Not found" }, 404);
    const rest = path.slice(base.length + "/boards".length);
    const storage = typeof options.storage === "function" ? await options.storage(request) : options.storage;

    if (rest === "" || rest === "/") {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
      return json(await storage.list());
    }

    const match = /^\/([^/]+)$/.exec(rest);
    if (!match) return json({ error: "Not found" }, 404);
    let id: string;
    try {
      id = decodeURIComponent(match[1]!);
    } catch {
      return json({ error: "Bad board id" }, 400);
    }

    switch (request.method) {
      case "GET": {
        const board = await storage.load(id);
        return board ? json(board) : json({ error: "Not found" }, 404);
      }
      case "PUT": {
        const text = await request.text();
        if (new TextEncoder().encode(text).length > maxBytes) return json({ error: "Board too large" }, 413);
        let board;
        try {
          board = parseBoard(JSON.parse(text), options);
        } catch (error) {
          const message = error instanceof BoardFormatError ? error.message : "Body is not JSON";
          return json({ error: message }, 400);
        }
        if (board.id !== id) return json({ error: "Board id does not match the URL" }, 400);
        try {
          return json(await storage.save(board));
        } catch (error) {
          if (error instanceof ConflictError) return json({ error: error.message, current: error.current }, 409);
          throw error;
        }
      }
      case "DELETE":
        await storage.remove(id);
        return new Response(null, { status: 204 });
      default:
        return json({ error: "Method not allowed" }, 405);
    }
  };
}

export interface CollectionHandlerOptions<T extends { id: string }> {
  /** Route name, for example `widget-templates`: answers `/<basePath>/<path>` and `/<basePath>/<path>/:id`. */
  path: string;
  collection: Collection<T> | ((request: Request) => Collection<T> | Promise<Collection<T>>);
  /** Checks each item a client sends; throw to refuse it (400). */
  parse: Parser<T>;
  basePath?: string;
  maxBytes?: number;
}

/** The server side of `httpCollection`, for board and widget templates or anything with an id. */
export function createCollectionHandler<T extends { id: string }>(
  options: CollectionHandlerOptions<T>,
): (request: Request) => Promise<Response> {
  const prefix = `${(options.basePath ?? "").replace(/\/+$/, "")}/${options.path.replace(/^\/+|\/+$/g, "")}`;
  const maxBytes = options.maxBytes ?? 256 * 1024;

  return async (request) => {
    const path = new URL(request.url).pathname;
    if (path !== prefix && path !== `${prefix}/` && !path.startsWith(`${prefix}/`)) return json({ error: "Not found" }, 404);
    const rest = path.slice(prefix.length);
    const collection = typeof options.collection === "function" ? await options.collection(request) : options.collection;

    if (rest === "" || rest === "/") {
      if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);
      return json(await collection.list());
    }
    const match = /^\/([^/]+)$/.exec(rest);
    if (!match) return json({ error: "Not found" }, 404);
    let id: string;
    try {
      id = decodeURIComponent(match[1]!);
    } catch {
      return json({ error: "Bad id" }, 400);
    }
    switch (request.method) {
      case "GET": {
        const item = await collection.get(id);
        return item ? json(item) : json({ error: "Not found" }, 404);
      }
      case "PUT": {
        const text = await request.text();
        if (new TextEncoder().encode(text).length > maxBytes) return json({ error: "Too large" }, 413);
        let item: T;
        try {
          item = options.parse(JSON.parse(text));
        } catch (error) {
          return json({ error: error instanceof BoardFormatError ? error.message : "Body is not valid" }, 400);
        }
        if (item.id !== id) return json({ error: "Id does not match the URL" }, 400);
        return json(await collection.put(item));
      }
      case "DELETE":
        await collection.remove(id);
        return new Response(null, { status: 204 });
      default:
        return json({ error: "Method not allowed" }, 405);
    }
  };
}

/** Try each handler in turn; the first answer that is not a 404 wins. */
export function chainHandlers(
  ...handlers: ((request: Request) => Promise<Response>)[]
): (request: Request) => Promise<Response> {
  return async (request) => {
    let last = json({ error: "Not found" }, 404);
    for (const handler of handlers) {
      last = await handler(request.clone());
      if (last.status !== 404) return last;
    }
    return last;
  };
}

export { memoryStorage, type BoardStorage } from "./storage.js";
export { memoryCollection, parseTemplate, parseWidgetTemplate, type Collection } from "./collections.js";
