"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefCallback } from "react";
import { visibleItems, type GridMetrics, type Layout } from "@manuel-software/widget-layouts";

const useBrowserLayoutEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;

/** Width of an element in pixels, padding included. Undefined on the server and until it is on the page. */
export function useElementWidth(): [ref: RefCallback<HTMLElement>, width: number | undefined] {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState<number>();

  useBrowserLayoutEffect(() => {
    if (!element) return;

    const measure = () => setWidth(element.clientWidth);
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(element);

    return () => observer.disconnect();
  }, [element]);

  return [setElement, width];
}

const none: ReadonlySet<string> = new Set();

const sameIds = (a: ReadonlySet<string>, b: ReadonlySet<string>) =>
  a.size === b.size && [...a].every((id) => b.has(id));

/**
 * Ids of the widgets inside the window, plus `overscan` pixels above and below. Put `ref` on the
 * element the grid starts in. Empty on the server and until it is on the page.
 */
export function useVisibleWidgets(
  layout: Layout,
  metrics: GridMetrics,
  overscan?: number,
): [ref: RefCallback<HTMLElement>, visible: ReadonlySet<string>] {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [visible, setVisible] = useState(none);
  const shown = useRef(none);
  const measure = useRef(() => {});
  const { rowHeight, gap, top } = metrics;

  useBrowserLayoutEffect(() => {
    measure.current = () => {
      if (!element) return;

      const viewport = { scrollTop: -element.getBoundingClientRect().top, height: window.innerHeight };
      const next = visibleItems(layout, viewport, { rowHeight, gap, top }, overscan);
      if (sameIds(shown.current, next)) return;

      shown.current = next;
      setVisible(next);
    };
    measure.current();
  }, [element, layout, rowHeight, gap, top, overscan]);

  useBrowserLayoutEffect(() => {
    if (!element) return;

    let frame = 0;
    const schedule = () => {
      if (frame) return;

      frame = requestAnimationFrame(() => {
        frame = 0;
        measure.current();
      });
    };

    const observer = new ResizeObserver(schedule);
    observer.observe(element);
    observer.observe(document.documentElement);
    // Scroll events do not bubble: capture also hears a scrolling element around the grid.
    window.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
    };
  }, [element]);

  return [setElement, visible];
}
