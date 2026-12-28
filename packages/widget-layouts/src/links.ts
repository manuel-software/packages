import { defaultNewId, type BoardOptions } from "./board.js";
import type { WidgetRegistry } from "./registry.js";
import { templateFromBoard, type Template } from "./templates.js";
import type { Board, WidgetConfig, WidgetInstance } from "./types.js";

/**
 * Templates that stay linked. A widget made from (or saved as) a widget template remembers it:
 * it can sync from it later, unlink, or follow every change automatically (`autoApply`).
 * Boards link to board templates the same way.
 */

/** Saved settings for one kind of widget, which many widgets can share. */
export interface WidgetTemplate {
  id: string;
  /** The widget type these settings are for. */
  type: string;
  name: string;
  config: WidgetConfig;
  updatedAt: string;
}

const stamp = (options: BoardOptions) => (options.now?.() ?? new Date()).toISOString();

/** Names compare trimmed and case-insensitively, so "Main" and " main" clash. */
export const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** True when `name` is not empty and no other entry (except `exceptId`) uses it. */
export function isNameAvailable(name: string, existing: { id: string; name: string }[], exceptId?: string): boolean {
  if (!name.trim()) return false;
  return !existing.some((entry) => entry.id !== exceptId && sameName(entry.name, name));
}

function assertTemplatable(registry: WidgetRegistry, type: string) {
  if (registry.require(type).supportsTemplates === false) throw new Error(`Widget type "${type}" does not use templates`);
}

function withWidget(board: Board, widget: WidgetInstance, options: BoardOptions): Board {
  return { ...board, widgets: { ...board.widgets, [widget.id]: widget }, updatedAt: stamp(options) };
}

function widgetOf(board: Board, id: string): WidgetInstance {
  const widget = board.widgets[id];
  if (!widget) throw new Error(`No widget "${id}" on this board`);
  return widget;
}

/** A new widget template from one widget's settings, and the board with that widget linked to it. */
export function makeWidgetTemplate(
  board: Board,
  widgetId: string,
  meta: { name: string; id?: string },
  options: BoardOptions = {},
): { board: Board; template: WidgetTemplate } {
  const widget = widgetOf(board, widgetId);
  const template: WidgetTemplate = {
    id: meta.id ?? (options.newId ?? defaultNewId)(),
    type: widget.type,
    name: meta.name,
    config: structuredClone(widget.config),
    updatedAt: stamp(options),
  };
  return { board: withWidget(board, { ...widget, templateId: template.id }, options), template };
}

/** A blank widget template: the widget type's defaults. */
export function blankWidgetTemplate(
  registry: WidgetRegistry,
  type: string,
  meta: { name: string; id?: string },
  options: BoardOptions = {},
): WidgetTemplate {
  assertTemplatable(registry, type);
  return {
    id: meta.id ?? (options.newId ?? defaultNewId)(),
    type,
    name: meta.name,
    config: registry.config(type),
    updatedAt: stamp(options),
  };
}

/** Replace a widget's settings with the template's and link it. */
export function applyWidgetTemplate(
  board: Board,
  registry: WidgetRegistry,
  widgetId: string,
  template: WidgetTemplate,
  link: { autoApply?: boolean } = {},
  options: BoardOptions = {},
): Board {
  const widget = widgetOf(board, widgetId);
  if (widget.type !== template.type) {
    throw new Error(`Template "${template.name}" is for "${template.type}", not "${widget.type}"`);
  }
  assertTemplatable(registry, widget.type);
  const next: WidgetInstance = {
    ...widget,
    config: registry.config(widget.type, structuredClone(template.config)),
    templateId: template.id,
  };
  const autoApply = link.autoApply ?? widget.autoApply;
  if (autoApply) next.autoApply = true;
  else delete next.autoApply;
  return withWidget(board, next, options);
}

/** Pull the linked template's current settings into the widget. */
export function syncWidget(
  board: Board,
  registry: WidgetRegistry,
  widgetId: string,
  template: WidgetTemplate,
  options: BoardOptions = {},
): Board {
  if (widgetOf(board, widgetId).templateId !== template.id) throw new Error(`Widget "${widgetId}" is not linked to "${template.name}"`);
  return applyWidgetTemplate(board, registry, widgetId, template, {}, options);
}

/** Forget the link; the widget keeps its current settings. */
export function unlinkWidget(board: Board, widgetId: string, options: BoardOptions = {}): Board {
  const { templateId: _t, autoApply: _a, ...widget } = widgetOf(board, widgetId);
  return withWidget(board, widget, options);
}

/** Turn following the template on or off for a linked widget. */
export function setWidgetAutoApply(board: Board, widgetId: string, autoApply: boolean, options: BoardOptions = {}): Board {
  const widget = widgetOf(board, widgetId);
  if (!widget.templateId) throw new Error(`Widget "${widgetId}" is not linked to a template`);
  const next = { ...widget };
  if (autoApply) next.autoApply = true;
  else delete next.autoApply;
  return withWidget(board, next, options);
}

/**
 * After a widget template changes: give its new settings to every widget on the board that
 * follows it (`autoApply`). Returns the board unchanged when none does.
 */
export function cascadeWidgetTemplate(
  board: Board,
  registry: WidgetRegistry,
  template: WidgetTemplate,
  options: BoardOptions = {},
): { board: Board; changed: string[] } {
  const changed = Object.values(board.widgets)
    .filter((widget) => widget.templateId === template.id && widget.autoApply)
    .map((widget) => widget.id);
  let next = board;
  for (const id of changed) next = applyWidgetTemplate(next, registry, id, template, {}, options);
  return { board: next, changed };
}

/** Widgets on the board linked to a template, for "used by N widgets" before deleting it. */
export function linkedWidgets(board: Board, templateId: string): WidgetInstance[] {
  return Object.values(board.widgets).filter((widget) => widget.templateId === templateId);
}

/** After a template is deleted: unlink every widget that pointed at it. */
export function forgetWidgetTemplate(board: Board, templateId: string, options: BoardOptions = {}): Board {
  return linkedWidgets(board, templateId).reduce((next, widget) => unlinkWidget(next, widget.id, options), board);
}

/** Copy settings (and template link) from one widget to another of the same type. */
export function copyWidgetConfig(
  board: Board,
  registry: WidgetRegistry,
  fromId: string,
  toId: string,
  options: BoardOptions = {},
  source: Board = board,
): Board {
  const from = widgetOf(source, fromId);
  const to = widgetOf(board, toId);
  if (from.type !== to.type) throw new Error(`Cannot copy "${from.type}" settings into a "${to.type}" widget`);
  const next: WidgetInstance = { ...to, config: registry.config(to.type, structuredClone(from.config)) };
  delete next.templateId;
  delete next.autoApply;
  if (from.templateId) next.templateId = from.templateId;
  if (from.autoApply) next.autoApply = true;
  return withWidget(board, next, options);
}

/** A board template from the board, and the board linked to it. */
export function makeBoardTemplate(
  board: Board,
  meta: { id: string; name: string; description?: string },
  options: BoardOptions = {},
): { board: Board; template: Template } {
  const template = templateFromBoard(board, meta, options);
  return { board: { ...board, templateId: template.id, updatedAt: stamp(options) }, template };
}

/** Link a board to a template (without changing it) or unlink it with `null`. */
export function linkBoard(
  board: Board,
  templateId: string | null,
  link: { autoApply?: boolean } = {},
  options: BoardOptions = {},
): Board {
  const { templateId: _t, autoApply: _a, ...rest } = board;
  if (templateId === null) return { ...rest, updatedAt: stamp(options) };
  return { ...rest, templateId, ...(link.autoApply ? { autoApply: true } : {}), updatedAt: stamp(options) };
}

/**
 * A copy of a board under a new id and name: fresh widget ids, same settings, same links,
 * revision 0 so it saves as a new board.
 */
export function copyBoard(board: Board, meta: { name: string; id?: string }, options: BoardOptions = {}): Board {
  const newId = options.newId ?? defaultNewId;
  const ids = new Map(Object.keys(board.widgets).map((id) => [id, newId()]));
  const widgets: Board["widgets"] = {};
  for (const widget of Object.values(board.widgets)) {
    const id = ids.get(widget.id)!;
    widgets[id] = { ...structuredClone(widget), id };
  }
  const layouts = Object.fromEntries(
    Object.entries(board.layouts).map(([name, layout]) => [name, layout.map((item) => ({ ...item, i: ids.get(item.i)! }))]),
  );
  return {
    ...board,
    id: meta.id ?? newId(),
    name: meta.name,
    widgets,
    layouts,
    revision: 0,
    updatedAt: stamp(options),
  };
}

/** Syncing a linked board is the same as resetting it to its template. */
export { resetToTemplate as syncBoard } from "./templates.js";
