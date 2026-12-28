import type { WidgetConfig } from "./types.js";

export interface WidgetSize {
  w: number;
  h: number;
}

/** What the app knows about one kind of widget. The view that draws it stays in the app. */
export interface WidgetDefinition<C extends WidgetConfig = WidgetConfig> {
  type: string;
  title: string;
  description?: string;
  /** Size of a new widget, in grid cells. */
  defaultSize: WidgetSize;
  minSize?: WidgetSize;
  maxSize?: WidgetSize;
  /** Settings a new widget starts with; saved settings are merged over them. */
  defaults: C;
  /**
   * Clean up settings read from storage or typed by a user. Throw to reject them.
   * Runs after the defaults are merged in.
   */
  parse?: (config: C) => C;
  /** At most this many on one board. */
  limit?: number;
  /** False hides widget templates for this kind of widget. Defaults to true. */
  supportsTemplates?: boolean;
}

export class UnknownWidgetError extends Error {
  readonly type: string;
  constructor(type: string) {
    super(`Unknown widget type "${type}"`);
    this.type = type;
    this.name = "UnknownWidgetError";
  }
}

export interface WidgetRegistry {
  register<C extends WidgetConfig>(definition: WidgetDefinition<C>): WidgetRegistry;
  get(type: string): WidgetDefinition | undefined;
  /** Like `get`, but throws `UnknownWidgetError`. */
  require(type: string): WidgetDefinition;
  has(type: string): boolean;
  list(): WidgetDefinition[];
  /** Defaults merged with `config`, then `parse`. */
  config(type: string, config?: WidgetConfig): WidgetConfig;
}

export function createRegistry(definitions: WidgetDefinition<any>[] = []): WidgetRegistry {
  const byType = new Map<string, WidgetDefinition>();

  const registry: WidgetRegistry = {
    register(definition) {
      if (byType.has(definition.type)) throw new Error(`Widget type "${definition.type}" is already registered`);
      byType.set(definition.type, definition as unknown as WidgetDefinition);
      return registry;
    },
    get: (type) => byType.get(type),
    require(type) {
      const definition = byType.get(type);
      if (!definition) throw new UnknownWidgetError(type);
      return definition;
    },
    has: (type) => byType.has(type),
    list: () => [...byType.values()],
    config(type, config = {}) {
      const definition = registry.require(type);
      const merged = { ...structuredClone(definition.defaults), ...config };
      return definition.parse ? definition.parse(merged) : merged;
    },
  };

  for (const definition of definitions) registry.register(definition);
  return registry;
}

/** Typed helper so a definition's `defaults` and `parse` agree. */
export function defineWidget<C extends WidgetConfig>(definition: WidgetDefinition<C>): WidgetDefinition<C> {
  return definition;
}
