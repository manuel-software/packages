import type { WidgetRegistry } from "./registry.js";
import { BOARD_SCHEMA_VERSION, type Board, type LayoutItem, type WidgetInstance } from "./types.js";

/** Reading boards back from storage: check the shape, upgrade old versions, drop what the app no longer knows. */

export class BoardFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BoardFormatError";
  }
}

/** Upgrades from version N to N + 1, keyed by N. Version 1 is the first, so there are none yet. */
export type Migrations = Record<number, (board: Record<string, unknown>) => Record<string, unknown>>;

export interface ParseOptions {
  /** With a registry, widgets of unknown types are dropped and settings get defaults and `parse`. */
  registry?: WidgetRegistry;
  migrations?: Migrations;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isInt = (value: unknown): value is number => Number.isInteger(value);

function fail(message: string): never {
  throw new BoardFormatError(message);
}

function parseItem(value: unknown): LayoutItem {
  if (!isObject(value) || typeof value.i !== "string") fail("Layout item without an id");
  const item: LayoutItem = { i: value.i, x: 0, y: 0, w: 1, h: 1 };
  for (const key of ["x", "y", "w", "h"] as const) {
    if (!isInt(value[key])) fail(`Layout item "${value.i}" has no whole-number ${key}`);
    item[key] = value[key];
  }
  for (const key of ["minW", "minH", "maxW", "maxH"] as const) {
    if (value[key] !== undefined) {
      if (!isInt(value[key])) fail(`Layout item "${value.i}" has a bad ${key}`);
      item[key] = value[key];
    }
  }
  if (value.static === true) item.static = true;
  return item;
}

function parseWidget(id: string, value: unknown): WidgetInstance {
  if (!isObject(value) || typeof value.type !== "string") fail(`Widget "${id}" has no type`);
  if (value.config !== undefined && !isObject(value.config)) fail(`Widget "${id}" has bad settings`);
  return {
    id,
    type: value.type,
    config: (value.config as Record<string, unknown> | undefined) ?? {},
    ...(typeof value.title === "string" ? { title: value.title } : {}),
    ...(typeof value.templateId === "string" ? { templateId: value.templateId } : {}),
    ...(value.autoApply === true ? { autoApply: true } : {}),
  };
}

/** Turn stored JSON (already parsed) into a board, or throw `BoardFormatError`. */
export function parseBoard(input: unknown, options: ParseOptions = {}): Board {
  if (!isObject(input)) fail("A board must be an object");
  let raw = input;
  let version = isInt(raw.schemaVersion) ? raw.schemaVersion : fail("Board has no schemaVersion");
  if (version > BOARD_SCHEMA_VERSION) fail(`Board version ${version} is newer than this library (${BOARD_SCHEMA_VERSION})`);
  while (version < BOARD_SCHEMA_VERSION) {
    const step = options.migrations?.[version] ?? fail(`No migration from board version ${version}`);
    raw = step(raw);
    version += 1;
  }

  if (typeof raw.id !== "string" || !raw.id) fail("Board has no id");
  if (typeof raw.name !== "string") fail("Board has no name");
  if (!isObject(raw.widgets)) fail("Board has no widgets object");
  if (!isObject(raw.layouts)) fail("Board has no layouts object");

  const widgets: Board["widgets"] = {};
  for (const [id, value] of Object.entries(raw.widgets)) {
    const widget = parseWidget(id, value);
    const registry = options.registry;
    if (registry) {
      if (!registry.has(widget.type)) continue;
      widget.config = registry.config(widget.type, widget.config);
    }
    widgets[id] = widget;
  }

  const layouts: Board["layouts"] = {};
  for (const [name, value] of Object.entries(raw.layouts)) {
    if (!Array.isArray(value)) fail(`Layout "${name}" is not a list`);
    layouts[name] = value.map(parseItem).filter((item) => widgets[item.i]);
  }

  return {
    schemaVersion: BOARD_SCHEMA_VERSION,
    id: raw.id,
    name: raw.name,
    ...(typeof raw.templateId === "string" ? { templateId: raw.templateId } : {}),
    ...(raw.autoApply === true ? { autoApply: true } : {}),
    widgets,
    layouts,
    revision: isInt(raw.revision) ? raw.revision : 0,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date(0).toISOString(),
  };
}
