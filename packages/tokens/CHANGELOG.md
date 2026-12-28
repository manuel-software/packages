# Changelog

## 0.2.1

- `syntax` colours now follow GitHub's code palette (light and dark), which Manuel preferred over the cobalt-based set. `function` is a shade darker than GitHub's so it keeps 4.5:1 on the line highlight. The line highlight and status tints are unchanged.

## 0.2.0

- Status colours `success`, `warning`, `info` with `-soft` tints, plus `destructive-soft` (in `color`, `--*`, Tailwind `*`).
- Code colours `syntax` (`--syntax-*`), six categorical colours `palette` (`--palette-1..6`).
- `radius-full`, and small text sizes `text-meta` 12px, `text-ui` 13px, `text-body` 15px.
- `demo.css`: variables, system dark mode and the shared chrome for demo pages.
- Nothing existing changed. See ADR design/0002.

## 0.1.1

- First release from the release workflow (staged on npm, approved by a maintainer).
- Adds npm keywords and this changelog. No token values changed.

## 0.1.0

- First release: colours, type, spacing, radius, slide and chart tokens, logos and line icons.
