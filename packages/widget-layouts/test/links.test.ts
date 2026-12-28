import { describe, expect, it } from "vitest";
import {
  applyWidgetTemplate,
  blankWidgetTemplate,
  boardFromTemplate,
  cascadeWidgetTemplate,
  copyBoard,
  copyWidgetConfig,
  createRegistry,
  defineWidget,
  forgetWidgetTemplate,
  isNameAvailable,
  isValidLayout,
  itemSpan,
  linkBoard,
  linkedWidgets,
  makeBoardTemplate,
  makeWidgetTemplate,
  setWidgetAutoApply,
  syncBoard,
  syncWidget,
  templateFromBoard,
  unlinkWidget,
  updateWidget,
  visibleItems,
} from "../src/index.js";
import { counterIds, fixedNow, registry, trading } from "./fixtures.js";

const options = () => ({ newId: counterIds(), now: fixedNow });
const start = () => boardFromTemplate(trading, registry(), { ...options(), id: "desk" });

describe("widget templates", () => {
  it("saves a widget as a template and links it", () => {
    const { board, template } = makeWidgetTemplate(start(), "id1", { name: "Fast chart", id: "t1" }, options());
    expect(template).toEqual({ id: "t1", type: "chart", name: "Fast chart", config: { symbol: "BTC-USD", interval: "1m" }, updatedAt: "2026-12-28T12:00:00.000Z" });
    expect(board.widgets.id1!.templateId).toBe("t1");
  });

  it("applies, syncs and unlinks", () => {
    const template = { id: "t1", type: "chart", name: "ETH 5m", config: { symbol: "ETH-USD", interval: "5m" }, updatedAt: "" };
    let board = applyWidgetTemplate(start(), registry(), "id1", template, { autoApply: true });
    expect(board.widgets.id1).toMatchObject({ templateId: "t1", autoApply: true, config: { symbol: "ETH-USD", interval: "5m" } });

    board = updateWidget(board, registry(), "id1", { config: { interval: "1h" } });
    board = syncWidget(board, registry(), "id1", template);
    expect(board.widgets.id1!.config.interval).toBe("5m");

    board = unlinkWidget(board, "id1");
    expect(board.widgets.id1!.templateId).toBeUndefined();
    expect(board.widgets.id1!.autoApply).toBeUndefined();
    expect(board.widgets.id1!.config.symbol).toBe("ETH-USD");
    expect(() => syncWidget(board, registry(), "id1", template)).toThrow(/not linked/);
  });

  it("refuses a template of another type or a type without templates", () => {
    const notes = { id: "t", type: "notes", name: "n", config: {}, updatedAt: "" };
    expect(() => applyWidgetTemplate(start(), registry(), "id1", notes)).toThrow(/is for "notes"/);
    const reg = createRegistry([defineWidget({ type: "clock", title: "Clock", defaultSize: { w: 1, h: 1 }, defaults: {}, supportsTemplates: false })]);
    expect(() => blankWidgetTemplate(reg, "clock", { name: "x" })).toThrow(/does not use templates/);
    expect(blankWidgetTemplate(registry(), "chart", { name: "Blank", id: "b" }, options()).config).toEqual({ symbol: "BTC-USD", interval: "1m" });
  });

  it("cascades a template change only to widgets that follow it", () => {
    const template = { id: "t1", type: "chart", name: "T", config: { symbol: "SOL-USD" }, updatedAt: "" };
    let board = applyWidgetTemplate(start(), registry(), "id1", template, { autoApply: true });
    board = applyWidgetTemplate(board, registry(), "id2", template);
    const changedTemplate = { ...template, config: { symbol: "ADA-USD", interval: "15m" } };
    const result = cascadeWidgetTemplate(board, registry(), changedTemplate);
    expect(result.changed).toEqual(["id1"]);
    expect(result.board.widgets.id1!.config.symbol).toBe("ADA-USD");
    expect(result.board.widgets.id2!.config.symbol).toBe("SOL-USD");
    expect(linkedWidgets(result.board, "t1").map((w) => w.id)).toEqual(["id1", "id2"]);

    const off = setWidgetAutoApply(result.board, "id1", false);
    expect(cascadeWidgetTemplate(off, registry(), template).changed).toEqual([]);
    expect(linkedWidgets(forgetWidgetTemplate(off, "t1"), "t1")).toEqual([]);
  });

  it("copies settings between widgets of the same type", () => {
    let board = updateWidget(start(), registry(), "id2", { config: { interval: "1d" } });
    board = copyWidgetConfig(board, registry(), "id2", "id1");
    expect(board.widgets.id1!.config).toEqual({ symbol: "ETH-USD", interval: "1d" });
    expect(() => copyWidgetConfig(board, registry(), "id3", "id1")).toThrow(/Cannot copy/);
  });

  it("checks names case-insensitively", () => {
    const existing = [{ id: "a", name: "Main" }];
    expect(isNameAvailable(" main ", existing)).toBe(false);
    expect(isNameAvailable("main", existing, "a")).toBe(true);
    expect(isNameAvailable("  ", existing)).toBe(false);
    expect(isNameAvailable("Side", existing)).toBe(true);
  });
});

describe("board templates and copies", () => {
  it("saves a board as a template, links it and syncs back", () => {
    const { board, template } = makeBoardTemplate(start(), { id: "bt", name: "Mine" });
    expect(board.templateId).toBe("bt");
    const linked = linkBoard(board, "bt", { autoApply: true });
    const synced = syncBoard({ ...linked, revision: 4 }, template, registry(), options());
    expect(synced).toMatchObject({ id: "desk", templateId: "bt", autoApply: true, revision: 4 });
    expect(linkBoard(linked, null).templateId).toBeUndefined();
  });

  it("keeps widget-template links through a board template", () => {
    const tpl = { id: "t1", type: "chart", name: "T", config: { symbol: "X" }, updatedAt: "" };
    const board = applyWidgetTemplate(start(), registry(), "id1", tpl, { autoApply: true });
    const again = boardFromTemplate(templateFromBoard(board, { id: "b", name: "B" }), registry(), options());
    expect(Object.values(again.widgets).find((w) => w.templateId === "t1")).toMatchObject({ autoApply: true });
  });

  it("copies a board with fresh ids", () => {
    const original = start();
    const copy = copyBoard({ ...original, revision: 5 }, { name: "Copy", id: "copy" }, { newId: () => `n${Math.random()}` });
    expect(copy).toMatchObject({ id: "copy", name: "Copy", revision: 0, templateId: "trading" });
    const ids = Object.keys(copy.widgets);
    expect(ids.some((id) => original.widgets[id])).toBe(false);
    expect(copy.layouts.lg!.every((item) => copy.widgets[item.i])).toBe(true);
    expect(isValidLayout(copy.layouts.lg!, 12)).toBe(true);
  });
});

describe("visible widgets", () => {
  const layout = [
    { i: "top", x: 0, y: 0, w: 12, h: 4 },
    { i: "middle", x: 0, y: 10, w: 12, h: 4 },
    { i: "far", x: 0, y: 40, w: 12, h: 4 },
  ];
  const metrics = { rowHeight: 40, gap: 10 };

  it("measures items in pixels", () => {
    expect(itemSpan(layout[1]!, metrics)).toEqual({ top: 500, bottom: 690 });
  });

  it("keeps only what is on screen, plus the overscan", () => {
    expect([...visibleItems(layout, { scrollTop: 0, height: 400 }, metrics, 0)]).toEqual(["top"]);
    expect([...visibleItems(layout, { scrollTop: 0, height: 400 }, metrics, 150)]).toEqual(["top", "middle"]);
    expect([...visibleItems(layout, { scrollTop: 1900, height: 400 }, metrics)]).toEqual(["far"]);
  });
});
