# layouts/0001: Widget layouts as a framework-free model with swappable storage

## Status

Accepted, 2026-12-28. Linear MAN-74.

## Context

Customisable screens (pick a template, drag and resize widgets, change their settings, keep it all between visits) come back in report builders, dashboards, CMS home screens and internal tools. Each time the same pieces get rebuilt: grid maths, a list of widget kinds, starting templates, saving per user, and a way to change widgets without breaking saved screens. The drawing part already has good libraries (grid-layout-plus for Vue, react-grid-layout and others), and projects use different frameworks.

This package is written from scratch from general knowledge and public documentation of those grid libraries.

## Decision

`@manuel-software/widget-layouts` holds the model only, in plain TypeScript with no runtime dependencies:

- Layout items use the `i`, `x`, `y`, `w`, `h` fields the common grid libraries share, so any of them can draw a layout without a mapping layer. Grid maths (compaction, moves, free spots, phone layouts) is pure functions, so it also works on a server and in tests.
- A board is one JSON document: widgets by id, one layout per breakpoint, a schema version and a revision. Breakpoints the user never arranged are derived from wider ones.
- Storage is a four-method async interface. The package ships memory, `localStorage` and HTTP adapters, plus a web-standard `Request -> Response` handler for the HTTP contract, so a server can be any runtime with any database behind an adapter.
- Every save carries the revision it was based on; a stale save is refused with a conflict and the user picks which version to keep. No merging.
- Reading a board always goes through `parseBoard`: it checks the shape, runs migrations, drops unknown widget types and refreshes settings with current defaults.
- An optional store adds autosave (debounced) and a subscribe API that fits React, Vue, Svelte or plain DOM.

## Consequences

- No grid component and no framework binding in the package: an app adds its grid library and a few lines of glue (README shows grid-layout-plus). A thin Vue or React wrapper can become its own package if two projects need it.
- Last-writer-wins is avoided, but two people editing one board must resolve conflicts by hand. Fine for per-user boards; shared live editing would need another design.
- The HTTP contract is small and versionless; changing it later means a new adapter, not a change to boards.
- Published to public npm like the other packages; the first release waits for a maintainer.
