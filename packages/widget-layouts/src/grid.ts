import type { Layout, LayoutItem } from "./types.js";

/** Pure grid maths. Every function returns a new layout and never changes its input. */

export function collides(a: LayoutItem, b: LayoutItem): boolean {
  if (a.i === b.i) return false;
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** The first row below every item. */
export function bottom(layout: Layout): number {
  return layout.reduce((max, item) => Math.max(max, item.y + item.h), 0);
}

const int = (n: number, fallback: number) => (Number.isFinite(n) ? Math.round(n) : fallback);

/** Keep an item's size inside its own limits and the grid, and its position on the grid. */
export function clampItem(item: LayoutItem, cols: number): LayoutItem {
  const minW = Math.min(item.minW ?? 1, cols);
  const maxW = Math.min(item.maxW ?? cols, cols);
  const minH = item.minH ?? 1;
  const maxH = item.maxH ?? Infinity;
  const w = Math.max(minW, Math.min(maxW, int(item.w, minW)));
  const h = Math.max(minH, Math.min(maxH, int(item.h, minH)));
  const x = Math.max(0, Math.min(cols - w, int(item.x, 0)));
  const y = Math.max(0, int(item.y, 0));
  return { ...item, x, y, w, h };
}

function firstCollision(placed: LayoutItem[], item: LayoutItem): LayoutItem | undefined {
  return placed.find((other) => collides(other, item));
}

/**
 * Float every movable item up as far as it goes, then push it down past anything it overlaps.
 * Static items keep their place and the others flow around them. Items are placed in reading
 * order (top to bottom, then left to right); the `pinned` item, the one just moved or resized,
 * wins ties, so dropping it on another item's row puts it first.
 * The result has no overlaps and keeps the original array order.
 */
export function compact(layout: Layout, cols: number, pinned?: string): Layout {
  const clamped = layout.map((item) => clampItem(item, cols));
  const placed: LayoutItem[] = clamped.filter((item) => item.static === true);
  const out = new Map<string, LayoutItem>(placed.map((item) => [item.i, item]));

  const movable = clamped
    .filter((item) => item.static !== true)
    .sort((a, b) => a.y - b.y || Number(b.i === pinned) - Number(a.i === pinned) || a.x - b.x);

  for (const original of movable) {
    const item = { ...original };
    while (item.y > 0 && !firstCollision(placed, { ...item, y: item.y - 1 })) item.y -= 1;
    for (let hit = firstCollision(placed, item); hit; hit = firstCollision(placed, item)) {
      item.y = hit.y + hit.h;
    }
    placed.push(item);
    out.set(item.i, item);
  }
  return clamped.map((item) => out.get(item.i) ?? item);
}

function update(layout: Layout, id: string, change: Partial<LayoutItem>, cols: number): Layout {
  const target = layout.find((item) => item.i === id);
  if (!target || target.static) return compact(layout, cols);
  const next = layout.map((item) => (item.i === id ? { ...item, ...change } : item));
  return compact(next, cols, id);
}

/** Move one item; the others make room. */
export function moveItem(layout: Layout, id: string, x: number, y: number, cols: number): Layout {
  return update(layout, id, { x, y }, cols);
}

/** Resize one item within its limits; the others make room. */
export function resizeItem(layout: Layout, id: string, w: number, h: number, cols: number): Layout {
  return update(layout, id, { w, h }, cols);
}

/** The top-left free cell where a `w` by `h` item fits, scanning row by row. */
export function findFreeSpot(layout: Layout, w: number, h: number, cols: number): { x: number; y: number } {
  const width = Math.max(1, Math.min(w, cols));
  const probe: LayoutItem = { i: "\u0000probe", x: 0, y: 0, w: width, h };
  const last = bottom(layout);
  for (let y = 0; y <= last; y++) {
    for (let x = 0; x + width <= cols; x++) {
      probe.x = x;
      probe.y = y;
      if (!firstCollision(layout, probe)) return { x, y };
    }
  }
  return { x: 0, y: last };
}

export function removeItem(layout: Layout, id: string, cols: number): Layout {
  return compact(
    layout.filter((item) => item.i !== id),
    cols,
  );
}

/**
 * Fit a layout made for `fromCols` columns into `toCols`: positions and widths scale,
 * reading order (top to bottom, left to right) stays, and the result is compacted.
 */
export function deriveLayout(source: Layout, fromCols: number, toCols: number): Layout {
  const ratio = toCols / fromCols;
  const ordered = [...source].sort((a, b) => a.y - b.y || a.x - b.x);
  const scaled = ordered.map((item) => ({
    ...item,
    x: Math.floor(item.x * ratio),
    w: Math.max(1, Math.round(item.w * ratio)),
  }));
  return compact(scaled, toCols);
}

/** True when no two items overlap and every item is inside the grid. */
export function isValidLayout(layout: Layout, cols: number): boolean {
  const ids = new Set<string>();
  for (const item of layout) {
    if (ids.has(item.i)) return false;
    ids.add(item.i);
    if (item.x < 0 || item.y < 0 || item.w < 1 || item.h < 1 || item.x + item.w > cols) return false;
  }
  return layout.every((a) => layout.every((b) => !collides(a, b)));
}

export interface GridMetrics {
  /** Height of one grid row, in pixels. */
  rowHeight: number;
  /** Vertical gap between rows, in pixels. Defaults to 0. */
  gap?: number;
  /** Space above the first row, in pixels. Defaults to 0. */
  top?: number;
}

/** Where an item sits vertically, in pixels from the top of the grid. */
export function itemSpan(item: LayoutItem, metrics: GridMetrics): { top: number; bottom: number } {
  const gap = metrics.gap ?? 0;
  const top = (metrics.top ?? 0) + item.y * (metrics.rowHeight + gap);
  return { top, bottom: top + item.h * metrics.rowHeight + Math.max(0, item.h - 1) * gap };
}

/**
 * Ids of the items inside the visible part of a scrolling grid, plus `overscan` pixels above and
 * below so widgets are ready just before they scroll in. Mount (or subscribe to data for) only
 * these, and a long screen of heavy widgets costs no more than what fits on it.
 */
export function visibleItems(
  layout: Layout,
  viewport: { scrollTop: number; height: number },
  metrics: GridMetrics,
  overscan = 200,
): Set<string> {
  const from = viewport.scrollTop - overscan;
  const to = viewport.scrollTop + viewport.height + overscan;
  const ids = new Set<string>();
  for (const item of layout) {
    const span = itemSpan(item, metrics);
    if (span.bottom > from && span.top < to) ids.add(item.i);
  }
  return ids;
}
