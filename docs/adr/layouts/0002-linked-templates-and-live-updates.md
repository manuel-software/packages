# layouts/0002: Linked templates, template collections and live updates

## Status

Accepted, 2026-12-28. Linear MAN-74. Extends [layouts/0001](0001-framework-free-model-swappable-storage.md).

## Context

The first version treated a template as a starting point only: once a board was made, it forgot where it came from. Real customisable screens built on this pattern need more: a user saves a widget's settings as a template and reuses them in other widgets, keeps those widgets in step when the template changes, and sees edits from another tab without reloading. Long screens of heavy widgets also need to stop rendering what is scrolled away.

## Decision

- Two kinds of template: board templates (the existing `Template`) and widget templates (`WidgetTemplate`: one widget type's saved settings).
- Widgets and boards keep a `templateId` link and an optional `autoApply` flag. Pure functions make, apply, sync, unlink, copy and cascade; a cascade only touches items that follow the template, so nobody's screen changes behind their back unless they asked for it.
- Templates live in a generic `Collection` (list, get, put, remove) with memory, `localStorage` and HTTP versions and a server handler. Templates use last write wins; boards keep revisions and conflicts.
- `BoardStorage` gains an optional `watch`. The store takes another tab's save when it has nothing unsaved, and turns it into the usual conflict when it does. It ignores the echo of its own saves by the revision it expects.
- `visibleItems` turns a layout and a scroll position into the set of widgets on screen, as a pure function; mounting and pausing stay the app's job.

## Consequences

- Deleting a template is the app's call: `linkedWidgets` shows who uses it and `forgetWidgetTemplate` unlinks them. There are no cross-board cascades in the library, because it only sees one board at a time; a server can run `cascadeWidgetTemplate` over every stored board.
- The HTTP adapter does not watch yet: server push (SSE or WebSocket) is left to a custom adapter until a project needs it.
- Template scopes (personal or shared) and permissions stay in the app.
