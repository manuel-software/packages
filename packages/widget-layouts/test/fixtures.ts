import { createRegistry, defineWidget, type Template } from "../src/index.js";

export const fixedNow = () => new Date("2026-12-28T12:00:00.000Z");

export function counterIds() {
  let n = 0;
  return () => `id${++n}`;
}

export const registry = () =>
  createRegistry([
    defineWidget({
      type: "chart",
      title: "Price chart",
      defaultSize: { w: 6, h: 4 },
      minSize: { w: 3, h: 2 },
      defaults: { symbol: "BTC-USD", interval: "1m" },
      parse: (config) => {
        if (typeof config.symbol !== "string" || !config.symbol) throw new Error("symbol is required");
        return config;
      },
    }),
    defineWidget({
      type: "notes",
      title: "Notes",
      defaultSize: { w: 4, h: 2 },
      defaults: { text: "" },
      limit: 2,
    }),
  ]);

export const trading: Template = {
  id: "trading",
  name: "Trading",
  widgets: [
    { key: "main", type: "chart" },
    { key: "side", type: "chart", config: { symbol: "ETH-USD" } },
    { key: "memo", type: "notes", title: "Plan" },
  ],
  layouts: {
    lg: [
      { key: "main", x: 0, y: 0, w: 8, h: 6 },
      { key: "side", x: 8, y: 0, w: 4, h: 3 },
      { key: "memo", x: 8, y: 3, w: 4, h: 3 },
    ],
  },
};
