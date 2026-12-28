import { breakpointOrder, defaultNewId, type BoardOptions } from "./board.js";
import { compact } from "./grid.js";
import type { WidgetRegistry } from "./registry.js";
import { BOARD_SCHEMA_VERSION, defaultBreakpoints, type Board, type LayoutItem, type WidgetConfig } from "./types.js";

export interface TemplateWidget {
  /** Name of the widget inside the template; boards get fresh ids. */
  key: string;
  type: string;
  title?: string;
  config?: WidgetConfig;
  /** Keeps a widget-template link through the board template. */
  templateId?: string;
  autoApply?: boolean;
}

export type TemplatePlacement = Omit<LayoutItem, "i"> & { key: string };

/** A starting arrangement users pick from, then change freely. Plain JSON, so templates can be saved too. */
export interface Template {
  id: string;
  name: string;
  description?: string;
  widgets: TemplateWidget[];
  /** At least one breakpoint; the others are derived until the user arranges them. */
  layouts: Record<string, TemplatePlacement[]>;
}

/** A new board laid out like the template, with defaults filled in from the registry. */
export function boardFromTemplate(
  template: Template,
  registry: WidgetRegistry,
  options: BoardOptions & { id?: string; name?: string; autoApply?: boolean } = {},
): Board {
  const breakpoints = options.breakpoints ?? defaultBreakpoints;
  const newId = options.newId ?? defaultNewId;
  const ids = new Map<string, string>();
  const widgets: Board["widgets"] = {};

  for (const entry of template.widgets) {
    if (ids.has(entry.key)) throw new Error(`Template "${template.id}" repeats widget key "${entry.key}"`);
    const id = newId();
    ids.set(entry.key, id);
    widgets[id] = {
      id,
      type: entry.type,
      config: registry.config(entry.type, entry.config),
      ...(entry.title ? { title: entry.title } : {}),
      ...(entry.templateId ? { templateId: entry.templateId } : {}),
      ...(entry.templateId && entry.autoApply ? { autoApply: true } : {}),
    };
  }

  const layouts: Board["layouts"] = {};
  for (const [name, placements] of Object.entries(template.layouts)) {
    const breakpoint = breakpoints[name];
    if (!breakpoint) throw new Error(`Template "${template.id}" uses unknown breakpoint "${name}"`);
    const items: LayoutItem[] = placements.map(({ key, ...place }) => {
      const id = ids.get(key);
      if (!id) throw new Error(`Template "${template.id}" places unknown widget key "${key}"`);
      const definition = registry.require(widgets[id]!.type);
      const limits = {
        ...(definition.minSize ? { minW: definition.minSize.w, minH: definition.minSize.h } : {}),
        ...(definition.maxSize ? { maxW: definition.maxSize.w, maxH: definition.maxSize.h } : {}),
      };
      return { ...limits, ...place, i: id };
    });
    layouts[name] = compact(items, breakpoint.cols);
  }
  if (!Object.keys(layouts).length && template.widgets.length) {
    throw new Error(`Template "${template.id}" has widgets but no layout`);
  }

  return {
    schemaVersion: BOARD_SCHEMA_VERSION,
    id: options.id ?? newId(),
    name: options.name ?? template.name,
    templateId: template.id,
    ...(options.autoApply ? { autoApply: true } : {}),
    widgets,
    layouts,
    revision: 0,
    updatedAt: (options.now?.() ?? new Date()).toISOString(),
  };
}

/** Put a board back the way its template had it (or sync a linked one), keeping its id, name, revision and `autoApply`. */
export function resetToTemplate(
  board: Board,
  template: Template,
  registry: WidgetRegistry,
  options: BoardOptions = {},
): Board {
  const fresh = boardFromTemplate(template, registry, {
    ...options,
    id: board.id,
    name: board.name,
    autoApply: board.autoApply === true,
  });
  return { ...fresh, revision: board.revision };
}

/** Turn a user's board into a template others can start from. Widget ids become keys w1, w2, ... */
export function templateFromBoard(
  board: Board,
  meta: { id: string; name: string; description?: string },
  options: BoardOptions = {},
): Template {
  const breakpoints = options.breakpoints ?? defaultBreakpoints;
  const keys = new Map(Object.keys(board.widgets).map((id, index) => [id, `w${index + 1}`]));
  const widgets: TemplateWidget[] = Object.values(board.widgets).map((widget) => ({
    key: keys.get(widget.id)!,
    type: widget.type,
    config: structuredClone(widget.config),
    ...(widget.title ? { title: widget.title } : {}),
    ...(widget.templateId ? { templateId: widget.templateId } : {}),
    ...(widget.autoApply ? { autoApply: true } : {}),
  }));
  const layouts: Template["layouts"] = {};
  for (const name of breakpointOrder(breakpoints)) {
    const layout = board.layouts[name];
    if (!layout) continue;
    layouts[name] = layout.map(({ i, ...place }) => ({ ...place, key: keys.get(i)! }));
  }
  return { ...meta, widgets, layouts };
}
