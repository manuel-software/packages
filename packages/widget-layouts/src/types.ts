/** Where one widget sits on the grid, in columns and rows. Same field names as most grid libraries. */
export interface LayoutItem {
  /** The widget id this item places. */
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
  maxW?: number;
  maxH?: number;
  /** A static item never moves or resizes, and others flow around it. */
  static?: boolean;
}

export type Layout = LayoutItem[];

/** A named screen width: from `minWidth` pixels up, the grid has `cols` columns. */
export interface Breakpoint {
  minWidth: number;
  cols: number;
}

export type Breakpoints = Record<string, Breakpoint>;

/** Twelve columns on wide screens down to one on phones. */
export const defaultBreakpoints: Breakpoints = {
  lg: { minWidth: 1200, cols: 12 },
  md: { minWidth: 996, cols: 10 },
  sm: { minWidth: 768, cols: 6 },
  xs: { minWidth: 480, cols: 4 },
  xxs: { minWidth: 0, cols: 1 },
};

export type WidgetConfig = Record<string, unknown>;

/** One widget on a board: its kind and its own settings. */
export interface WidgetInstance<C extends WidgetConfig = WidgetConfig> {
  id: string;
  type: string;
  title?: string;
  config: C;
  /** The widget template this widget follows, if any. */
  templateId?: string;
  /** Take the template's new settings whenever it changes. */
  autoApply?: boolean;
}

export const BOARD_SCHEMA_VERSION = 1;

/** Everything a user customised on one screen, ready to save anywhere as JSON. */
export interface Board {
  schemaVersion: number;
  id: string;
  name: string;
  /** The template the board started from, so it can be reset or synced. */
  templateId?: string;
  /** Take the template's new arrangement whenever it changes. */
  autoApply?: boolean;
  widgets: Record<string, WidgetInstance>;
  /** One layout per breakpoint name. A missing breakpoint is derived from a wider one. */
  layouts: Record<string, Layout>;
  /** Bumped on every save; the server uses it to refuse a stale write. */
  revision: number;
  updatedAt: string;
}

export interface BoardSummary {
  id: string;
  name: string;
  revision: number;
  updatedAt: string;
}
