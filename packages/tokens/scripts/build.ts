// Generates dist/ from src/design-system.json (the design system's tokens.json, unchanged)
// and src/slides.json. Never edit dist/ by hand: change the sources and run `pnpm run build`.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");
const read = (path: string) => JSON.parse(readFileSync(join(root, path), "utf8"));

type Theme = "light" | "dark";
type ColorToken = { name: string; value: string | Record<Theme, string> };
type Style = { name: string; fontSize: string; lineHeight?: number | string; fontWeight: number; letterSpacing?: string };

const ds = read("src/design-system.json");
const slides = read("src/slides.json");
const header = "/* @manuel-software/tokens: generated from the manuel.software design system. Do not edit. */\n";

// Colours: resolve "{alias}" values, keep the design system's (shadcn) names.
function resolve(theme: Theme): Record<string, string> {
  const raw = Object.fromEntries(
    (ds.color.tokens as ColorToken[]).map((t) => [t.name, typeof t.value === "string" ? t.value : t.value[theme]]),
  );
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(raw)) {
    const alias = /^\{(.+)\}$/.exec(value);
    out[name] = alias ? raw[alias[1]] : value;
  }
  return out;
}

const color = { light: resolve("light"), dark: resolve("dark") };
const tokenList = (family: { tokens: { name: string; value: string }[] }) =>
  Object.fromEntries(family.tokens.map((t) => [t.name, t.value]));
const spacing = tokenList(ds.spacing);
const radius = tokenList(ds.radius);
const font = {
  sans: ds.type.families.sans as string,
  mono: ds.type.families.mono as string,
  families: { sans: "Host Grotesk", mono: "JetBrains Mono" },
  googleFontsUrl:
    "https://fonts.googleapis.com/css2?family=Host+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap",
};
const type = Object.fromEntries(
  (ds.type.groups as { family: string; styles: Style[] }[]).flatMap((g) =>
    g.styles.map((s) => [
      s.name,
      { family: g.family, fontSize: s.fontSize, lineHeight: s.lineHeight ?? null, fontWeight: s.fontWeight, letterSpacing: s.letterSpacing ?? null },
    ]),
  ),
);
const chart = slides.chart as Record<Theme, Record<string, string>>;
const slide = {
  canvas: slides.canvas,
  type: Object.fromEntries((slides.type as { name: string }[]).map(({ name, ...s }) => [name, s])),
  minFontSize: slides.minFontSize,
  statement: slides.statement,
  cover: slides.cover,
};

const tokens = { color, chart, font, type, spacing, radius, slide };

// tokens.css: plain CSS variables, the same names the site uses.
const vars = (entries: Record<string, string>, indent = "  ") =>
  Object.entries(entries).map(([k, v]) => `${indent}--${k}: ${v};`).join("\n");
const tokensCss =
  header +
  `:root {\n${vars(color.light)}\n${vars(Object.fromEntries(Object.entries(chart.light).map(([k, v]) => [`chart-${k}`, v])))}\n` +
  `  --radius: ${radius["radius-md"]};\n${vars(spacing)}\n  --ms-font-sans: ${font.sans};\n  --ms-font-mono: ${font.mono};\n}\n\n` +
  `.dark {\n${vars(color.dark)}\n${vars(Object.fromEntries(Object.entries(chart.dark).map(([k, v]) => [`chart-${k}`, v])))}\n}\n`;

// tailwind.css: Tailwind v4 theme. Import after tokens.css.
const colorNames = [...Object.keys(color.light), ...Object.keys(chart.light).map((k) => `chart-${k}`)];
const tailwindCss =
  header +
  `@theme {\n  --font-sans: var(--ms-font-sans);\n  --font-mono: var(--ms-font-mono);\n}\n\n` +
  `@theme inline {\n${colorNames.map((n) => `  --color-${n}: var(--${n});`).join("\n")}\n` +
  `  --radius-sm: ${radius["radius-sm"]};\n${["md", "lg", "xl", "2xl", "3xl", "4xl"].map((s) => `  --radius-${s}: var(--radius);`).join("\n")}\n}\n`;

// tailwind-preset.cjs: Tailwind v3 preset with the same names.
const preset = {
  darkMode: "class",
  theme: {
    extend: {
      colors: Object.fromEntries(colorNames.map((n) => [n, `var(--${n})`])),
      fontFamily: { sans: ["var(--ms-font-sans)"], mono: ["var(--ms-font-mono)"] },
      borderRadius: { sm: radius["radius-sm"], DEFAULT: "var(--radius)", md: "var(--radius)", lg: "var(--radius)" },
      spacing: Object.fromEntries(Object.entries(spacing).map(([k, v]) => [k.replace("space-", "ms-"), v])),
    },
  },
};

// Icons: one inline (currentColor) string each, plus accent-coloured files for <img> use.
const iconDir = join(root, "icons");
const icons = Object.fromEntries(
  readdirSync(iconDir)
    .filter((f) => f.endsWith(".svg"))
    .sort()
    .map((f) => [f.replace(/\.svg$/, ""), readFileSync(join(iconDir, f), "utf8").trim()]),
);

rmSync(dist, { recursive: true, force: true });
for (const theme of ["light", "dark"] as const) {
  mkdirSync(join(dist, "icons", theme), { recursive: true });
  for (const [name, svg] of Object.entries(icons)) {
    writeFileSync(join(dist, "icons", theme, `${name}.svg`), svg.replace('stroke="currentColor"', `stroke="${color[theme].accent}"`) + "\n");
  }
}

const json = (v: unknown) => JSON.stringify(v, null, 2);
const js = Object.entries({ ...tokens, icons }).map(([k, v]) => `export const ${k} = ${json(v)};`).join("\n\n");
const dts = Object.entries({ ...tokens, icons })
  .map(([k, v]) => `export declare const ${k}: ${json(v).replace(/^(\s*)"([a-z][\w]*)":/gim, "$1readonly $2:").replace(/^(\s*)("[^"]+"):/gm, "$1readonly $2:")};`)
  .join("\n\n");

writeFileSync(join(dist, "index.js"), `${header}${js}\n\nexport const tokens = { ${Object.keys(tokens).join(", ")} };\n`);
writeFileSync(join(dist, "index.d.ts"), `${header}${dts}\n\nexport declare const tokens: { ${Object.keys(tokens).map((k) => `readonly ${k}: typeof ${k}`).join("; ")} };\n`);
writeFileSync(join(dist, "tokens.css"), tokensCss);
writeFileSync(join(dist, "tailwind.css"), tailwindCss);
writeFileSync(join(dist, "tokens.json"), json(tokens) + "\n");
writeFileSync(join(dist, "tailwind-preset.cjs"), `${header}module.exports = ${json(preset)};\n`);
writeFileSync(join(dist, "tailwind-preset.d.cts"), `${header}declare const preset: ${json(preset)};\nexport = preset;\n`);
console.log(`built ${Object.keys(color.light).length} colours, ${Object.keys(type).length} type styles, ${Object.keys(icons).length} icons`);
