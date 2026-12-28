import { describe, expect, it } from "vitest";
import {
  addWidget,
  boardFromTemplate,
  breakpointFor,
  emptyBoard,
  isValidLayout,
  layoutFor,
  removeWidget,
  resetToTemplate,
  setLayout,
  templateFromBoard,
  UnknownWidgetError,
  updateWidget,
} from "../src/index.js";
import { counterIds, fixedNow, registry, report } from "./fixtures.js";

const options = () => ({ newId: counterIds(), now: fixedNow });

describe("templates", () => {
  it("builds a board with fresh ids, defaults and limits", () => {
    const board = boardFromTemplate(report, registry(), options());
    expect(board).toMatchObject({ id: "id4", name: "Monthly report", templateId: "monthly-report", revision: 0, updatedAt: "2026-12-28T12:00:00.000Z" });
    expect(board.widgets.id1).toEqual({ id: "id1", type: "chart", config: { metric: "revenue", period: "month" } });
    expect(board.widgets.id2!.config.metric).toBe("signups");
    expect(board.widgets.id3!.title).toBe("Plan");
    expect(board.layouts.lg![0]).toEqual({ i: "id1", x: 0, y: 0, w: 8, h: 6, minW: 3, minH: 2 });
  });

  it("rejects templates that place unknown keys or types", () => {
    expect(() => boardFromTemplate({ ...report, layouts: { lg: [{ key: "nope", x: 0, y: 0, w: 1, h: 1 }] } }, registry())).toThrow(/unknown widget key/);
    expect(() => boardFromTemplate({ ...report, widgets: [{ key: "x", type: "clock" }] }, registry())).toThrow(UnknownWidgetError);
  });

  it("round-trips a board through templateFromBoard", () => {
    const board = boardFromTemplate(report, registry(), options());
    const template = templateFromBoard(board, { id: "mine", name: "Mine" });
    const again = boardFromTemplate(template, registry(), options());
    expect(Object.values(again.widgets).map((w) => w.config)).toEqual(Object.values(board.widgets).map((w) => w.config));
    expect(again.layouts.lg!.map(({ i: _i, ...rest }) => rest)).toEqual(board.layouts.lg!.map(({ i: _i, ...rest }) => rest));
  });

  it("resets a board but keeps id, name and revision", () => {
    const board = { ...boardFromTemplate(report, registry(), options()), name: "Home", revision: 7 };
    const changed = removeWidget(board, "id1");
    const reset = resetToTemplate(changed, report, registry(), options());
    expect(reset).toMatchObject({ id: board.id, name: "Home", revision: 7 });
    expect(Object.keys(reset.widgets)).toHaveLength(3);
  });
});

describe("breakpoints", () => {
  it("picks the breakpoint for a width", () => {
    expect(breakpointFor(1400)).toBe("lg");
    expect(breakpointFor(800)).toBe("sm");
    expect(breakpointFor(320)).toBe("xxs");
  });

  it("derives layouts the user never arranged", () => {
    const board = boardFromTemplate(report, registry(), options());
    const phone = layoutFor(board, "xxs");
    expect(phone.map((item) => item.i)).toEqual(["id1", "id2", "id3"]);
    expect(isValidLayout(phone, 1)).toBe(true);
    expect(layoutFor(emptyBoard("x", options()), "md")).toEqual([]);
  });
});

describe("board operations", () => {
  it("adds a widget at a free spot on every arranged breakpoint", () => {
    let board = boardFromTemplate(report, registry(), options());
    board = setLayout(board, "xxs", layoutFor(board, "xxs"));
    const { board: next, widget } = addWidget(board, registry(), { type: "notes", id: "n2" });
    expect(widget).toEqual({ id: "n2", type: "notes", config: { text: "" } });
    expect(next.layouts.lg!.find((item) => item.i === "n2")).toMatchObject({ x: 0, y: 6, w: 4, h: 2 });
    expect(next.layouts.xxs!.find((item) => item.i === "n2")).toMatchObject({ x: 0, w: 1 });
    expect(board.widgets.n2).toBeUndefined();
  });

  it("starts the widest layout on an empty board", () => {
    const { board } = addWidget(emptyBoard("x", options()), registry(), { type: "chart", id: "c" });
    expect(board.layouts).toEqual({ lg: [{ i: "c", x: 0, y: 0, w: 6, h: 4, minW: 3, minH: 2 }] });
  });

  it("enforces a widget's limit", () => {
    const opts = options();
    let board = emptyBoard("x", opts);
    board = addWidget(board, registry(), { type: "notes" }, opts).board;
    board = addWidget(board, registry(), { type: "notes" }, opts).board;
    expect(() => addWidget(board, registry(), { type: "notes" })).toThrow(/At most 2/);
  });

  it("stores a grid's layout, dropping unknown ids and fixing overlaps", () => {
    const board = boardFromTemplate(report, registry(), options());
    const next = setLayout(board, "lg", [
      { i: "id1", x: 0, y: 0, w: 6, h: 2 },
      { i: "id2", x: 0, y: 0, w: 6, h: 2 },
      { i: "ghost", x: 0, y: 0, w: 1, h: 1 },
    ]);
    expect(next.layouts.lg!.map((item) => item.i)).toEqual(["id1", "id2"]);
    expect(isValidLayout(next.layouts.lg!, 12)).toBe(true);
  });

  it("updates settings through the definition's parse", () => {
    const board = boardFromTemplate(report, registry(), options());
    const next = updateWidget(board, registry(), "id1", { config: { period: "week" }, title: "Main" });
    expect(next.widgets.id1).toMatchObject({ title: "Main", config: { metric: "revenue", period: "week" } });
    expect(() => updateWidget(board, registry(), "id1", { config: { metric: "" } })).toThrow(/metric/);
    expect(updateWidget(next, registry(), "id1", { title: null }).widgets.id1!.title).toBeUndefined();
  });

  it("removes a widget everywhere", () => {
    const board = removeWidget(boardFromTemplate(report, registry(), options()), "id2");
    expect(board.widgets.id2).toBeUndefined();
    expect(board.layouts.lg!.find((item) => item.i === "id3")).toMatchObject({ y: 0 });
  });
});
