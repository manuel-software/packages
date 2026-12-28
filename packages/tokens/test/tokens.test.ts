import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { chart, color, icons, palette, radius, slide, spacing, syntax, text, tokens } from "../dist/index.js";
import preset from "../dist/tailwind-preset.cjs";

const root = join(import.meta.dirname, "..");
const file = (path: string) => readFileSync(join(root, path), "utf8");
const ds = JSON.parse(file("src/design-system.json"));

function luminance(hex: string): number {
  const rgb = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const themes = ["light", "dark"] as const;

describe("colours", () => {
  it("has every design system colour in both themes", () => {
    for (const t of ds.color.tokens) {
      expect(color.light).toHaveProperty(t.name);
      expect(color.dark).toHaveProperty(t.name);
    }
  });

  it("keeps azulejo cobalt as the only accent", () => {
    expect(color.light.accent).toBe("#1d3fd8");
    expect(color.dark.accent).toBe("#7b93ff");
    expect(color.light["accent-text"]).toBe(color.light.accent);
  });

  for (const theme of themes) {
    const c = color[theme];
    it(`${theme}: text pairs reach 4.5:1`, () => {
      for (const fg of ["foreground", "muted-foreground", "faint", "accent", "destructive"] as const) {
        expect(contrast(c[fg], c.background)).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(c["accent-foreground"], c.accent)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c["primary-foreground"], c.primary)).toBeGreaterThanOrEqual(4.5);
    });

    it(`${theme}: controls and chart series reach 3:1`, () => {
      expect(contrast(c.input, c.background)).toBeGreaterThanOrEqual(3);
      for (const s of ["series-1", "series-2", "series-3"]) {
        expect(contrast(chart[theme][s as "series-1"], c.background)).toBeGreaterThanOrEqual(3);
      }
    });
  }
});

describe("design review additions (design/0002)", () => {
  for (const theme of themes) {
    const c = color[theme];
    it(`${theme}: status colours read as text and their tints keep text readable`, () => {
      for (const s of ["success", "warning", "info", "destructive"] as const) {
        expect(contrast(c[s], c.background)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c[s], c[`${s}-soft`])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(c.foreground, c[`${s}-soft`])).toBeGreaterThanOrEqual(7);
      }
      expect(c.info).toBe(c.accent);
    });

    it(`${theme}: code colours reach 4.5:1 on the page and on the highlight`, () => {
      for (const [name, value] of Object.entries(syntax[theme])) {
        if (name === "highlight") continue;
        expect(contrast(value, c.background), name).toBeGreaterThanOrEqual(4.5);
        expect(contrast(value, syntax[theme].highlight), name).toBeGreaterThanOrEqual(4.5);
      }
    });

    it(`${theme}: six categorical colours, accent first, each 3:1 on the page`, () => {
      expect(palette[theme]).toHaveLength(6);
      expect(palette[theme][0]).toBe(c.accent);
      for (const p of palette[theme]) expect(contrast(p, c.background)).toBeGreaterThanOrEqual(3);
      expect(new Set(palette[theme]).size).toBe(6);
    });
  }

  it("adds a pill radius and three small text sizes", () => {
    expect(radius["radius-full"]).toBe("9999px");
    expect(text).toEqual({ "text-meta": "12px", "text-ui": "13px", "text-body": "15px" });
  });

  it("demo.css follows the system dark mode and keeps the demos' short names", () => {
    const css = file("dist/demo.css");
    expect(css).toContain("@media (prefers-color-scheme: dark)");
    expect(css).toContain(`--destructive: ${color.dark.destructive};`);
    for (const alias of ["--bg", "--fg", "--muted-fg", "--err", "--ok", "--sans", "--mono"]) expect(css).toContain(`${alias}: var(`);
    expect(css).toContain("--palette-6:");
    expect(css).toContain("header {");
  });

  it("tokens.css stays class-based for the site", () => {
    const css = file("dist/tokens.css");
    expect(css).not.toContain("prefers-color-scheme");
    expect(css).toContain(`--success: ${color.light.success};`);
    expect(css).toContain(`--syntax-keyword: ${syntax.light.keyword};`);
  });
});

describe("scale", () => {
  it("radius is 6px on buttons and inputs", () => {
    expect(radius["radius-md"]).toBe("6px");
  });

  it("spacing only uses the 4px-based steps", () => {
    for (const [name, value] of Object.entries(spacing)) {
      expect(value).toBe(`${Number(name.replace("space-", "")) * 4}px`);
    }
  });

  it("slides use nothing under 24px", () => {
    for (const s of Object.values(slide.type)) expect(s.fontSize).toBeGreaterThanOrEqual(slide.minFontSize);
    expect(slide.minFontSize).toBe(24);
    expect(slide.statement).toEqual({ background: color.dark.background, foreground: color.dark.foreground, accent: color.dark.accent, rule: color.dark.border });
  });
});

describe("outputs", () => {
  it("tokens.css carries both themes", () => {
    const css = file("dist/tokens.css");
    expect(css).toContain(`--background: ${color.light.background};`);
    expect(css).toContain(`.dark {`);
    expect(css).toContain(`--accent: ${color.dark.accent};`);
  });

  it("the Tailwind v4 theme and v3 preset name every colour", () => {
    const css = file("dist/tailwind.css");
    for (const name of Object.keys(color.light)) {
      expect(css).toContain(`--color-${name}: var(--${name});`);
      expect(preset.theme.extend.colors).toHaveProperty(name);
    }
  });

  it("tokens.json matches the JS export", () => {
    expect(JSON.parse(file("dist/tokens.json"))).toEqual(JSON.parse(JSON.stringify(tokens)));
  });
});

describe("logos", () => {
  const names = ["wordmark", "mark", "avatar"];
  it("ships wordmark, mark and avatar in light and dark", () => {
    expect(readdirSync(join(root, "logos")).sort()).toEqual(names.flatMap((n) => [`${n}-dark.svg`, `${n}-light.svg`]).sort());
  });

  for (const theme of themes) {
    it(`${theme}: ink and cursor come from the tokens`, () => {
      for (const n of names) {
        const svg = file(`logos/${n}-${theme}.svg`);
        expect(svg).toContain(`fill="${color[theme].accent}"`);
        expect(svg).toContain(`stroke="${theme === "light" ? color.light.foreground : color.dark.foreground}"`);
        expect(svg).not.toContain("<text");
      }
    });
  }
});

describe("icons", () => {
  it("ships about 20 thin line icons with no fills", () => {
    const list = Object.entries(icons);
    expect(list.length).toBeGreaterThanOrEqual(15);
    expect(list.length).toBeLessThanOrEqual(25);
    for (const [, svg] of list) {
      expect(svg).toContain('fill="none"');
      expect(svg).toContain('stroke-width="1.5"');
      expect(svg).not.toMatch(/<(path|circle|rect|ellipse|polygon)[^>]* fill="(?!none)/);
    }
  });

  for (const theme of themes) {
    it(`${theme}: <img> files are stroked in the accent`, () => {
      const svg = file(`dist/icons/${theme}/check.svg`);
      expect(svg).toContain(`stroke="${color[theme].accent}"`);
    });
  }
});
