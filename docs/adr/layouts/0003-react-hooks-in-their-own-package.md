# layouts/0003: React hooks in their own package

## Status

Accepted, 2026-12-29. Linear MAN-216. Extends [layouts/0001](0001-framework-free-model-swappable-storage.md).

## Context

`layouts/0001` kept framework code out of `widget-layouts` and left a thin wrapper for when two projects need it. Two dashboards now plan to use the library, and the ones in React would each write the same code: subscribe to the store, load a board without racing, save before leaving, pick the breakpoint, track what is on screen. Most of that is easy to get slightly wrong with Strict Mode, server rendering and Next.js.

## Decision

- A separate package, `@manuel-software/widget-layouts-react`, with React and `widget-layouts` as peer dependencies. `widget-layouts` stays free of any framework.
- Hooks only. The app picks the grid; the demo and tests use react-grid-layout.
- Opening boards on one store goes through a queue. A later request always wins, and the next board waits until unsaved changes are saved.
- `setLayout` takes only positions and sizes of widgets the board knows, and ignores reports that change nothing. A layout derived for a phone is stored only when the user really rearranges it.
- The built files keep `"use client"`, so Next.js apps import the hooks directly.

## Consequences

- A Vue or Svelte wrapper can follow the same shape in its own package when a project needs it.
- A save that keeps failing holds the next board back. The app has to show the status and offer a retry.
- The package follows React's major versions separately from the model.
