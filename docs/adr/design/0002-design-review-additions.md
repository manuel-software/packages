# design/0002: Status colours, code colours, a categorical palette and a demo stylesheet

## Status

Accepted, 2026-12-28. Linear MAN-138. Amended the same day: decision 4 now uses GitHub's code colours. Picks made from the recommended options of the design review doc (https://claude.ai/artifact/R7CjYPSk4mD8srn8sBzuLc) while Manuel was away; each one can be changed in the rollout PRs.

## Context

An audit of every public page, demo and app found values the design system has no token for, so each surface made its own: success, warning and info colours (Pong chat, photobooth notices, site callouts and diffs), pill corners, 11 to 15px UI text, syntax colours (blog code blocks, demo code panes), per-user colours (Pong chat) and data-viz states. 16 demo pages also carried the same copied block of about 80 lines of CSS with their own variable names, and its error red had drifted from `destructive`.

## Decision

The eight answers (1A 2A 3A 4A 5A 6B 7A 8A):

1. Status colours: add `success`, `warning`, `info` (= `accent`) and a `-soft` tint for each plus `destructive-soft`, light and dark. Text reaches 4.5:1 on the page and on its tint. Tints exist only behind status messages; the accent keeps its "no tints" rule everywhere else.
2. Corners: add `radius-full` (pills). Everything else snaps to the existing 4px and 6px.
3. Small text: add `text-meta` 12px, `text-ui` 13px, `text-body` 15px. Named so they do not change Tailwind's own `text-xs`/`text-sm`/`text-base`.
4. Code: one syntax theme (`syntax.*`, `--syntax-*`), used by the blog and every demo. Changed 2026-12-28 after seeing it live: Manuel preferred GitHub's code colours, so the blog uses the github-light/github-dark Shiki themes again and `syntax.*` follows GitHub's palette (tokens 0.2.1). The new line highlights (added, removed, focused, error, warning) stay on the token tints.
5. Demo pages: `@manuel-software/tokens/demo.css` carries the variables, dark mode from the system setting (or `.dark`/`.light` on `<html>`), the short names the demos used (`--bg`, `--err`, ...) and the shared header, buttons and footer. `tokens.css` stays class-based so the site does not change.
6. Raycaster and fractals keep their own dark "game screen" mood, with the dark cobalt instead of violet and the brand fonts.
7. The photobooth app and the Pong original page move onto the tokens. Game canvases keep their colours.
8. Six categorical colours (`palette`, `--palette-1..6`), accent first, each 3:1 on the page. The new tokens live in `src/additions.json` until the design system artifact gets them, together with the slide and chart tokens.

## Consequences

Tokens 0.2.0 is a minor release: nothing existing changes. Demos drop their copied CSS for one import, so a later change to the look is one release plus a dependency bump per repo. The design system artifact is behind the package until the additions are moved in.
