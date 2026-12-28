import type { WidgetTemplate } from "./links.js";
import { BoardFormatError } from "./parse.js";
import type { HttpStorageOptions, StringStore } from "./storage.js";
import { HttpStorageError } from "./storage.js";
import type { Template, TemplatePlacement, TemplateWidget } from "./templates.js";

/**
 * Storage for things that are not boards: board templates, widget templates, anything with an id.
 * Last write wins (templates change rarely and by one person at a time); boards keep revisions.
 */
export interface Collection<T extends { id: string }> {
  list(): Promise<T[]>;
  get(id: string): Promise<T | null>;
  put(item: T): Promise<T>;
  remove(id: string): Promise<void>;
}

export type Parser<T> = (input: unknown) => T;

export function memoryCollection<T extends { id: string }>(initial: T[] = []): Collection<T> {
  const items = new Map(initial.map((item) => [item.id, structuredClone(item)]));
  return {
    list: async () => [...items.values()].map((item) => structuredClone(item)),
    get: async (id) => (items.has(id) ? structuredClone(items.get(id)!) : null),
    async put(item) {
      items.set(item.id, structuredClone(item));
      return structuredClone(item);
    },
    async remove(id) {
      items.delete(id);
    },
  };
}

export function localStorageCollection<T extends { id: string }>(options: {
  /** Name of the collection, part of every key: `prefix:name:id`. */
  name: string;
  parse: Parser<T>;
  prefix?: string;
  store?: StringStore;
}): Collection<T> {
  const prefix = `${options.prefix ?? "widget-layouts"}:${options.name}:`;
  const store = () => {
    const found = options.store ?? (globalThis as { localStorage?: StringStore }).localStorage;
    if (!found) throw new Error("No localStorage here; pass `store`");
    return found;
  };
  const read = (key: string): T | null => {
    const text = store().getItem(key);
    return text === null ? null : options.parse(JSON.parse(text));
  };
  return {
    async list() {
      const s = store();
      const out: T[] = [];
      for (let index = 0; index < s.length; index++) {
        const key = s.key(index);
        if (!key?.startsWith(prefix)) continue;
        try {
          const item = read(key);
          if (item) out.push(item);
        } catch {
          // Skip entries nobody can read.
        }
      }
      return out;
    },
    get: async (id) => read(prefix + id),
    async put(item) {
      store().setItem(prefix + item.id, JSON.stringify(item));
      return item;
    },
    async remove(id) {
      store().removeItem(prefix + id);
    },
  };
}

/**
 * A collection on a server: `GET /<path>`, `GET|PUT|DELETE /<path>/:id`.
 * `createCollectionHandler` from the `server` entry point answers these routes.
 */
export function httpCollection<T extends { id: string }>(
  options: Omit<HttpStorageOptions, "registry" | "migrations"> & { path: string; parse: Parser<T> },
): Collection<T> {
  const base = `${options.baseUrl.replace(/\/+$/, "")}/${options.path.replace(/^\/+|\/+$/g, "")}`;
  const url = (id?: string) => (id === undefined ? base : `${base}/${encodeURIComponent(id)}`);
  async function request(method: string, target: string, body?: unknown) {
    const headers = new Headers(await options.headers?.());
    headers.set("accept", "application/json");
    if (body !== undefined) headers.set("content-type", "application/json");
    const response = await (options.fetch ?? globalThis.fetch)(target, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok && !(method === "GET" && response.status === 404) && !(method === "DELETE" && response.status === 404)) {
      const detail = await response.text().catch(() => "");
      throw new HttpStorageError(response.status, `${method} ${target} failed: ${response.status} ${detail}`.trim());
    }
    return response;
  }
  return {
    async list() {
      const items = (await (await request("GET", url())).json()) as unknown[];
      return items.map(options.parse);
    },
    async get(id) {
      const response = await request("GET", url(id));
      return response.status === 404 ? null : options.parse(await response.json());
    },
    async put(item) {
      return options.parse(await (await request("PUT", url(item.id), item)).json());
    },
    async remove(id) {
      await request("DELETE", url(id));
    },
  };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isInt = (value: unknown): value is number => Number.isInteger(value);
const fail = (message: string): never => {
  throw new BoardFormatError(message);
};
const text = (value: unknown, what: string): string => (typeof value === "string" && value ? value : fail(`${what} is missing`));

export function parseWidgetTemplate(input: unknown): WidgetTemplate {
  if (!isObject(input)) return fail("A widget template must be an object");
  if (!isObject(input.config)) fail("Widget template has no settings");
  return {
    id: text(input.id, "Widget template id"),
    type: text(input.type, "Widget template type"),
    name: text(input.name, "Widget template name"),
    config: input.config as Record<string, unknown>,
    updatedAt: typeof input.updatedAt === "string" ? input.updatedAt : new Date(0).toISOString(),
  };
}

function parsePlacement(value: unknown): TemplatePlacement {
  if (!isObject(value)) return fail("Template placement must be an object");
  const place: TemplatePlacement = { key: text(value.key, "Placement key"), x: 0, y: 0, w: 1, h: 1 };
  for (const key of ["x", "y", "w", "h"] as const) place[key] = isInt(value[key]) ? value[key] : fail(`Placement "${place.key}" has no whole-number ${key}`);
  for (const key of ["minW", "minH", "maxW", "maxH"] as const) {
    if (value[key] !== undefined) place[key] = isInt(value[key]) ? value[key] : fail(`Placement "${place.key}" has a bad ${key}`);
  }
  if (value.static === true) place.static = true;
  return place;
}

export function parseTemplate(input: unknown): Template {
  if (!isObject(input)) return fail("A template must be an object");
  if (!Array.isArray(input.widgets)) fail("Template has no widgets list");
  if (!isObject(input.layouts)) fail("Template has no layouts");
  const widgets = (input.widgets as unknown[]).map((value): TemplateWidget => {
    if (!isObject(value)) return fail("Template widget must be an object");
    if (value.config !== undefined && !isObject(value.config)) fail("Template widget has bad settings");
    return {
      key: text(value.key, "Template widget key"),
      type: text(value.type, "Template widget type"),
      ...(typeof value.title === "string" ? { title: value.title } : {}),
      ...(isObject(value.config) ? { config: value.config } : {}),
      ...(typeof value.templateId === "string" ? { templateId: value.templateId } : {}),
      ...(value.autoApply === true ? { autoApply: true } : {}),
    };
  });
  const layouts: Template["layouts"] = {};
  for (const [name, value] of Object.entries(input.layouts as Record<string, unknown>)) {
    layouts[name] = Array.isArray(value) ? value.map(parsePlacement) : fail(`Template layout "${name}" is not a list`);
  }
  return {
    id: text(input.id, "Template id"),
    name: text(input.name, "Template name"),
    ...(typeof input.description === "string" ? { description: input.description } : {}),
    widgets,
    layouts,
  };
}
