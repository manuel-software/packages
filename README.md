# packages

Shared packages for manuel.software projects, published to npm under the `@manuel-software` scope. Anything that repeats across projects ends up here and keeps growing.

| Package | What |
| --- | --- |
| [`@manuel-software/tokens`](packages/tokens) | Design tokens: colours, type, spacing, radius, slides, charts, logos, icons |
| [`@manuel-software/capture`](packages/capture) | Camera for web apps: take a photo or record a short clip |
| [`@manuel-software/core`](packages/core) | Forms that post without a reload, field checks with hints, notices, a load-more gallery, and their styles |
| [`@manuel-software/canvas-capture-share`](packages/canvas-capture-share) | Snapshot, record and share a canvas demo. Source only, not on npm yet: projects copy `src/index.ts`. |
| [`@manuel-software/grid-dungeon`](packages/grid-dungeon) | Seeded grid dungeon: rooms, doors, spawns, BFS paths, line of sight. Source only, not on npm yet. |
| [`@manuel-software/widget-layouts`](packages/widget-layouts) | Customisable widget screens: grid maths, widget registry, templates, autosave, storage in the browser or on any server |
| [`@manuel-software/widget-layouts-react`](packages/widget-layouts-react) | React hooks for widget-layouts: open, draw and save a board, render only the widgets on screen |

| Template | What |
| --- | --- |
| [`templates/docs-site`](templates/docs-site) | Docs site for a project repo: Fumadocs, the design system, link previews, Playwright checks, Pages workflow. Copied in, not installed. |

| Image | What |
| --- | --- |
| [`docker/minilibx`](docker/minilibx) | `ghcr.io/manuel-software/minilibx`: builds, tests and screenshots MiniLibX programs headless |

## Work on it

Needs Node 22.18+ and pnpm (version in `package.json` `packageManager`; `corepack enable` picks it up).

```sh
pnpm install
pnpm run check                  # Turborepo: build, typecheck, test (Vitest) every package
scripts/check-consumer.sh npm   # pack and install like a consumer (npm, pnpm or bun)
```

## Add a package

1. `packages/<name>/` with a `package.json` named `@manuel-software/<name>`, `"version": "0.1.0"`, `"license": "MIT"`, `publishConfig.access: "public"`, and `build` and `prepack` scripts.
2. `build`, `typecheck` and `test` scripts (Vitest, tests in `packages/<name>/test/`); Turborepo picks them up.
3. A row in the table above, and an ADR in `docs/adr/` if it is a new kind of package.

## Release

Bump the package version on `main`, then push a tag `<name>-v<version>` (for example `tokens-v0.1.1`). The release workflow tests and runs `npm stage publish` with npm trusted publishing: no token. The version stays hidden until a maintainer approves it with 2FA: `npm stage list @manuel-software/<name>`, then `npm stage approve <id>` (or on npmjs.com).

## Decisions

[docs/adr](docs/adr/README.md).

## Licence

MIT for the code and tokens. The manuel.software name and logo files are not covered: all rights reserved. Lucide icons stay ISC. See [LICENSE](LICENSE).
