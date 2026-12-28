# @manuel-software/tokens

The manuel.software look as one package: colours (light and dark), type, spacing, radius, slide and chart tokens, the logo SVGs and a small line-icon set. Tokens only, no components.

Generated from the manuel.software design system (`src/design-system.json` is its `tokens.json`, unchanged) plus `src/slides.json`. Never edit `dist/`.

## Install

```sh
npm install @manuel-software/tokens   # or: pnpm add / bun add
```

## Use

CSS variables (shadcn names: `--background`, `--foreground`, `--accent`, ...). Put `class="dark"` on `<html>` for the dark theme.

```css
@import "@manuel-software/tokens/tokens.css";
@import "@manuel-software/tokens/tailwind.css"; /* Tailwind v4: bg-background, text-accent, rounded-md, font-mono */
```

Demo pages without a build step for CSS: `@manuel-software/tokens/demo.css` has the same variables, follows the system dark mode (or `.dark` / `.light` on `<html>`), keeps the short names older demos used (`--bg`, `--fg`, `--muted-fg`, `--err`, `--ok`, `--sans`, `--mono`) and styles the shared header, buttons and footer. Inline it or link it before the page's own styles.

Tailwind v3:

```js
// tailwind.config.js
module.exports = { presets: [require("@manuel-software/tokens/tailwind-preset")] };
```

TypeScript:

```ts
import { color, chart, syntax, palette, font, type, text, spacing, radius, slide, icons } from "@manuel-software/tokens";

color.light.accent; // "#1d3fd8"
slide.type.display.fontSize; // 120
```

Fonts: Host Grotesk and JetBrains Mono. `font.googleFontsUrl` loads both; `--ms-font-sans` and `--ms-font-mono` hold the stacks.

## Logos

`@manuel-software/tokens/logos/<name>-<theme>.svg`: `wordmark` (lockup, headers and documents), `mark` (box only, small spaces), `avatar` (512×512 on the page ground: profile pictures, favicons). `-light` is ink for paper, `-dark` is paper-ink for dark grounds. The text is outlined, so no font is needed.

Never retype `~/>` as text: use the SVG.

The name and logo files are not under the MIT licence: all rights reserved; use them unchanged to refer to manuel.software. See [LICENSE](LICENSE).

## Icons

20 thin line icons (Lucide, ISC licence, stroke 1.5): `@manuel-software/tokens/icons/<name>.svg` uses `currentColor`; `icons/light/<name>.svg` and `icons/dark/<name>.svg` are stroked in the accent for `<img>` in decks and docs. `icons.<name>` is the inline SVG string.

Rules:

- For the important bits of explainers, decks and docs only. The website keeps text glyphs.
- One icon per idea at most. Never decoration. Don't overuse them.
- Accent colour only. No fills.

## Slides

1920×1080, 128px margins, footer row at y 892. Type: display 120, h2 72, h3 40, body 28, mono and meta 24. Nothing under 24. Statement slides use the dark theme (`slide.statement`). Cover: the Burning Ship fractal on the right 38%.

## Charts

`chart.<theme>`: `series-1` (accent), `series-2` (ink), `series-3` (grey), `rest` for everything else, `grid`, `label`. Also CSS variables `--chart-*` and Tailwind colours `chart-*`.

## Status, code and categorical colours

- `success`, `warning`, `info` (= accent) and `destructive`, each with a `-soft` tint for message backgrounds. Tints only behind status messages.
- `syntax.<theme>`: keyword, string, number, comment, function, type, punctuation, variable, inserted, deleted, highlight. Use one theme for every code block.
- `palette.<theme>`: six categorical colours, accent first, for per-user colours and charts with more than three series.

## Small sizes

`text-meta` 12px, `text-ui` 13px, `text-body` 15px; `radius-full` for pills.
