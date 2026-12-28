import { compact, deriveLayout, findFreeSpot, isValidLayout, removeItem } from "./grid.js";
import type { WidgetRegistry } from "./registry.js";
import {
  BOARD_SCHEMA_VERSION,
  defaultBreakpoints,
  type Board,
  type Breakpoints,
  type Layout,
  type LayoutItem,
  type WidgetConfig,
  type WidgetInstance,
} from "./types.js";

/** Pure board operations. Each returns a new board; nothing is saved until a store or adapter does it. */

export interface BoardOptions {
  breakpoints?: Breakpoints;
  /** Makes ids for new widgets and boards. Defaults to `crypto.randomUUID`. */
  newId?: () => string;
  now?: () => Date;
}

export const defaultNewId = (): string => globalThis.crypto.randomUUID();

const stamp = (options: BoardOptions) => (options.now?.() ?? new Date()).toISOString();

/** Breakpoint names from the widest to the narrowest. */
export function breakpointOrder(breakpoints: Breakpoints): string[] {
  return Object.keys(breakpoints).sort((a, b) => breakpoints[b]!.minWidth - breakpoints[a]!.minWidth);
}

/** The breakpoint that applies at `width` pixels. */
export function breakpointFor(width: number, breakpoints: Breakpoints = defaultBreakpoints): string {
  const order = breakpointOrder(breakpoints);
  return order.find((name) => width >= breakpoints[name]!.minWidth) ?? order[order.length - 1]!;
}

const colsOf = (breakpoints: Breakpoints, name: string): number => {
  const breakpoint = breakpoints[name];
  if (!breakpoint) throw new Error(`Unknown breakpoint "${name}"`);
  return breakpoint.cols;
};

/**
 * The layout for one breakpoint. A breakpoint the user never arranged is derived from the
 * nearest wider one that has a layout (or the nearest narrower one), so phones get a sensible
 * stack without anyone designing it.
 */
export function layoutFor(board: Board, breakpoint: string, breakpoints: Breakpoints = defaultBreakpoints): Layout {
  const cols = colsOf(breakpoints, breakpoint);
  const own = board.layouts[breakpoint];
  if (own) return own;
  const order = breakpointOrder(breakpoints);
  const index = order.indexOf(breakpoint);
  const candidates = [...order.slice(0, index).reverse(), ...order.slice(index + 1)];
  const source = candidates.find((name) => board.layouts[name]);
  if (!source) return [];
  return deriveLayout(board.layouts[source]!, colsOf(breakpoints, source), cols);
}

/** Store what the grid reports after a drag or resize for one breakpoint. */
export function setLayout(
  board: Board,
  breakpoint: string,
  layout: Layout,
  options: BoardOptions = {},
): Board {
  const breakpoints = options.breakpoints ?? defaultBreakpoints;
  const cols = colsOf(breakpoints, breakpoint);
  const known = layout
    .filter((item) => board.widgets[item.i])
    .map(({ i, x, y, w, h, minW, minH, maxW, maxH, static: fixed }) =>
      strip({ i, x, y, w, h, minW, minH, maxW, maxH, static: fixed }),
    );
  const next = isValidLayout(known, cols) ? known : compact(known, cols);
  return { ...board, layouts: { ...board.layouts, [breakpoint]: next }, updatedAt: stamp(options) };
}

function strip(item: LayoutItem): LayoutItem {
  const out = { ...item } as Record<string, unknown>;
  for (const key of Object.keys(out)) if (out[key] === undefined) delete out[key];
  return out as unknown as LayoutItem;
}

export interface AddWidgetInput {
  type: string;
  config?: WidgetConfig;
  title?: string;
  id?: string;
}

/** Add a widget at the first free spot of every breakpoint that has a layout. */
export function addWidget(
  board: Board,
  registry: WidgetRegistry,
  input: AddWidgetInput,
  options: BoardOptions = {},
): { board: Board; widget: WidgetInstance } {
  const breakpoints = options.breakpoints ?? defaultBreakpoints;
  const definition = registry.require(input.type);
  if (definition.limit !== undefined) {
    const count = Object.values(board.widgets).filter((widget) => widget.type === input.type).length;
    if (count >= definition.limit) throw new Error(`At most ${definition.limit} "${input.type}" widgets on one board`);
  }
  const id = input.id ?? (options.newId ?? defaultNewId)();
  if (board.widgets[id]) throw new Error(`Widget id "${id}" is taken`);
  const widget: WidgetInstance = {
    id,
    type: input.type,
    config: registry.config(input.type, input.config),
    ...(input.title ? { title: input.title } : {}),
  };

  const names = Object.keys(board.layouts).length ? Object.keys(board.layouts) : [breakpointOrder(breakpoints)[0]!];
  const layouts = { ...board.layouts };
  for (const name of names) {
    const cols = colsOf(breakpoints, name);
    const layout = layouts[name] ?? [];
    const w = Math.min(definition.defaultSize.w, cols);
    const { h } = definition.defaultSize;
    const spot = findFreeSpot(layout, w, h, cols);
    const item = strip({
      i: id,
      ...spot,
      w,
      h,
      minW: definition.minSize?.w,
      minH: definition.minSize?.h,
      maxW: definition.maxSize?.w,
      maxH: definition.maxSize?.h,
    });
    layouts[name] = [...layout, item];
  }
  return {
    board: { ...board, widgets: { ...board.widgets, [id]: widget }, layouts, updatedAt: stamp(options) },
    widget,
  };
}

export function removeWidget(board: Board, id: string, options: BoardOptions = {}): Board {
  const breakpoints = options.breakpoints ?? defaultBreakpoints;
  if (!board.widgets[id]) return board;
  const { [id]: _removed, ...widgets } = board.widgets;
  const layouts = Object.fromEntries(
    Object.entries(board.layouts).map(([name, layout]) => [name, removeItem(layout, id, colsOf(breakpoints, name))]),
  );
  return { ...board, widgets, layouts, updatedAt: stamp(options) };
}

/** Change one widget's settings (merged over its current ones) or its title. */
export function updateWidget(
  board: Board,
  registry: WidgetRegistry,
  id: string,
  change: { config?: WidgetConfig; title?: string | null },
  options: BoardOptions = {},
): Board {
  const current = board.widgets[id];
  if (!current) throw new Error(`No widget "${id}" on this board`);
  const next: WidgetInstance = {
    ...current,
    config: change.config ? registry.config(current.type, { ...current.config, ...change.config }) : current.config,
  };
  if (change.title === null) delete next.title;
  else if (change.title !== undefined) next.title = change.title;
  return { ...board, widgets: { ...board.widgets, [id]: next }, updatedAt: stamp(options) };
}

export function renameBoard(board: Board, name: string, options: BoardOptions = {}): Board {
  return { ...board, name, updatedAt: stamp(options) };
}

export function emptyBoard(name: string, options: BoardOptions & { id?: string } = {}): Board {
  return {
    schemaVersion: BOARD_SCHEMA_VERSION,
    id: options.id ?? (options.newId ?? defaultNewId)(),
    name,
    widgets: {},
    layouts: {},
    revision: 0,
    updatedAt: stamp(options),
  };
}
