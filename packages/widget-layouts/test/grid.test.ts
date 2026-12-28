import { describe, expect, it } from "vitest";
import {
  bottom,
  clampItem,
  collides,
  compact,
  deriveLayout,
  findFreeSpot,
  isValidLayout,
  moveItem,
  removeItem,
  resizeItem,
  type Layout,
} from "../src/index.js";

const at = (layout: Layout, id: string) => layout.find((item) => item.i === id)!;

describe("grid", () => {
  it("detects overlap but not touching edges", () => {
    expect(collides({ i: "a", x: 0, y: 0, w: 2, h: 2 }, { i: "b", x: 1, y: 1, w: 2, h: 2 })).toBe(true);
    expect(collides({ i: "a", x: 0, y: 0, w: 2, h: 2 }, { i: "b", x: 2, y: 0, w: 2, h: 2 })).toBe(false);
  });

  it("clamps size to limits and position to the grid", () => {
    expect(clampItem({ i: "a", x: 10, y: -3, w: 20, h: 0, minH: 2 }, 12)).toEqual({ i: "a", x: 0, y: 0, w: 12, h: 2, minH: 2 });
    expect(clampItem({ i: "a", x: 11, y: 1.6, w: 3, h: 9, maxH: 4 }, 12)).toMatchObject({ x: 9, y: 2, w: 3, h: 4 });
  });

  it("floats items up and keeps array order", () => {
    const layout = compact(
      [
        { i: "a", x: 0, y: 5, w: 4, h: 2 },
        { i: "b", x: 0, y: 9, w: 4, h: 2 },
      ],
      12,
    );
    expect(layout.map((item) => [item.i, item.y])).toEqual([
      ["a", 0],
      ["b", 2],
    ]);
  });

  it("flows movable items around static ones", () => {
    const layout = compact(
      [
        { i: "s", x: 0, y: 0, w: 12, h: 2, static: true },
        { i: "a", x: 0, y: 0, w: 4, h: 2 },
      ],
      12,
    );
    expect(at(layout, "s").y).toBe(0);
    expect(at(layout, "a").y).toBe(2);
    expect(isValidLayout(layout, 12)).toBe(true);
  });

  it("moves an item below another to swap them", () => {
    const start: Layout = [
      { i: "a", x: 0, y: 0, w: 6, h: 2 },
      { i: "b", x: 0, y: 2, w: 6, h: 2 },
    ];
    const moved = moveItem(start, "a", 0, 3, 12);
    expect(at(moved, "b").y).toBe(0);
    expect(at(moved, "a").y).toBe(2);
  });

  it("pushes the item it lands on out of the way", () => {
    const start: Layout = [
      { i: "a", x: 0, y: 0, w: 6, h: 2 },
      { i: "b", x: 6, y: 0, w: 6, h: 2 },
    ];
    const moved = moveItem(start, "a", 6, 0, 12);
    expect(at(moved, "a")).toMatchObject({ x: 6, y: 0 });
    expect(at(moved, "b")).toMatchObject({ x: 6, y: 2 });
    expect(isValidLayout(moved, 12)).toBe(true);
  });

  it("does not move static items", () => {
    const start: Layout = [{ i: "s", x: 0, y: 0, w: 2, h: 2, static: true }];
    expect(moveItem(start, "s", 5, 5, 12)).toEqual(start);
  });

  it("resizes within limits and makes room", () => {
    const start: Layout = [
      { i: "a", x: 0, y: 0, w: 4, h: 2, maxW: 8 },
      { i: "b", x: 4, y: 0, w: 4, h: 2 },
    ];
    const resized = resizeItem(start, "a", 12, 3, 12);
    expect(at(resized, "a")).toMatchObject({ w: 8, h: 3 });
    expect(isValidLayout(resized, 12)).toBe(true);
  });

  it("finds the first free spot, row by row", () => {
    const layout: Layout = [
      { i: "a", x: 0, y: 0, w: 6, h: 2 },
      { i: "b", x: 6, y: 0, w: 3, h: 2 },
    ];
    expect(findFreeSpot(layout, 3, 2, 12)).toEqual({ x: 9, y: 0 });
    expect(findFreeSpot(layout, 4, 2, 12)).toEqual({ x: 0, y: 2 });
    expect(bottom(layout)).toBe(2);
  });

  it("closes the gap after a removal", () => {
    const layout = removeItem(
      [
        { i: "a", x: 0, y: 0, w: 12, h: 3 },
        { i: "b", x: 0, y: 3, w: 12, h: 2 },
      ],
      "a",
      12,
    );
    expect(layout).toEqual([{ i: "b", x: 0, y: 0, w: 12, h: 2 }]);
  });

  it("derives a one-column phone layout in reading order", () => {
    const wide: Layout = [
      { i: "right", x: 6, y: 0, w: 6, h: 2 },
      { i: "left", x: 0, y: 0, w: 6, h: 3 },
      { i: "under", x: 0, y: 3, w: 12, h: 1 },
    ];
    const phone = deriveLayout(wide, 12, 1);
    expect(phone.map((item) => [item.i, item.y, item.w])).toEqual([
      ["left", 0, 1],
      ["right", 3, 1],
      ["under", 5, 1],
    ]);
    expect(isValidLayout(phone, 1)).toBe(true);
  });

  it("rejects overlaps, duplicates and items off the grid", () => {
    expect(isValidLayout([{ i: "a", x: 10, y: 0, w: 4, h: 1 }], 12)).toBe(false);
    expect(
      isValidLayout(
        [
          { i: "a", x: 0, y: 0, w: 1, h: 1 },
          { i: "a", x: 1, y: 0, w: 1, h: 1 },
        ],
        12,
      ),
    ).toBe(false);
  });

  it("never leaves overlaps after random moves", () => {
    let seed = 7;
    const rand = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed % n;
    };
    let layout: Layout = Array.from({ length: 12 }, (_, k) => ({ i: `w${k}`, x: rand(10), y: rand(10), w: 1 + rand(5), h: 1 + rand(4) }));
    layout = compact(layout, 12);
    for (let step = 0; step < 300; step++) {
      const id = `w${rand(12)}`;
      layout = step % 2 ? moveItem(layout, id, rand(12), rand(20), 12) : resizeItem(layout, id, 1 + rand(8), 1 + rand(5), 12);
      expect(isValidLayout(layout, 12)).toBe(true);
    }
  });
});
