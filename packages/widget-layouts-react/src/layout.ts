"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  breakpointFor,
  defaultBreakpoints,
  layoutFor,
  type BoardStore,
  type Breakpoints,
  type Layout,
} from "@manuel-software/widget-layouts";

/** What a grid reports for one item. Anything else on it is ignored. */
export interface GridItem {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BoardLayout {
  breakpoint: string;
  cols: number;
  /** Stays the same object until this breakpoint's layout changes. Empty while no board is open. */
  layout: Layout;
  /** Hand over what the grid reports after a drag or resize. Reports that change nothing are ignored. */
  setLayout: (reported: readonly GridItem[]) => void;
}

const empty: Layout = [];

/**
 * The layout for a grid `width` pixels wide. Custom `breakpoints` must be the ones the store was
 * made with, defined outside the component.
 */
export function useBoardLayout(
  store: BoardStore,
  width: number,
  breakpoints: Breakpoints = defaultBreakpoints,
): BoardLayout {
  const readLayouts = () => store.getState().board?.layouts;
  const layouts = useSyncExternalStore(store.subscribe, readLayouts, readLayouts);
  const breakpoint = breakpointFor(width, breakpoints);

  const layout = useMemo(() => {
    const { board } = store.getState();
    return board && layouts ? layoutFor({ ...board, layouts }, breakpoint, breakpoints) : empty;
  }, [store, layouts, breakpoint, breakpoints]);

  const setLayout = useCallback(
    (reported: readonly GridItem[]) => {
      const { board } = store.getState();
      if (!board) return;

      const byId = new Map(reported.map((item) => [item.i, item]));
      let changed = false;
      const next = layoutFor(board, breakpoint, breakpoints).map((item) => {
        const moved = byId.get(item.i);
        if (!moved) return item;

        const { x, y, w, h } = moved;
        if (x === item.x && y === item.y && w === item.w && h === item.h) return item;

        changed = true;
        return { ...item, x, y, w, h };
      });

      if (changed) store.setLayout(breakpoint, next);
    },
    [store, breakpoint, breakpoints],
  );

  return { breakpoint, cols: breakpoints[breakpoint]!.cols, layout, setLayout };
}
