# @manuel-software/widget-layouts-react

React hooks for [`@manuel-software/widget-layouts`](../widget-layouts): open a board, draw it with any grid, save what the user changes, and render only the widgets on screen. Works with Next.js, server rendering and Strict Mode. React 18 or newer.

```sh
npm install @manuel-software/widget-layouts @manuel-software/widget-layouts-react
```

## A board with react-grid-layout

```tsx
"use client";

import GridLayout from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import { localStorageAdapter, type BoardStore } from "@manuel-software/widget-layouts";
import { useBoardLayout, useBoardStore, useElementWidth, useOpenBoard, useWidget } from "@manuel-software/widget-layouts-react";
import { registry, report } from "./widgets";

export function Dashboard({ id }: { id: string }) {
  const store = useBoardStore(() => ({ storage: localStorageAdapter(), registry }));
  const { ready, status } = useOpenBoard(store, id, { template: report });
  const [ref, width] = useElementWidth();

  return (
    <div ref={ref}>
      <p>{status}</p>
      {ready && width !== undefined && <Grid store={store} width={width} />}
    </div>
  );
}

function Grid({ store, width }: { store: BoardStore; width: number }) {
  const { cols, layout, setLayout } = useBoardLayout(store, width);

  return (
    <GridLayout width={width} layout={layout} gridConfig={{ cols }} onDragStop={setLayout} onResizeStop={setLayout}>
      {layout.map(({ i }) => (
        <div key={i}>
          <Widget store={store} id={i} />
        </div>
      ))}
    </GridLayout>
  );
}

function Widget({ store, id }: { store: BoardStore; id: string }) {
  const widget = useWidget(store, id);

  return <h2>{widget?.title ?? widget?.type}</h2>;
}
```

`widgets.ts` holds your registry and template: see the [widget-layouts README](../widget-layouts/README.md). [`demo/main.tsx`](demo/main.tsx) is a full page with drag, resize, add, remove and two boards.

## Hooks

| Hook | What it gives you |
| --- | --- |
| `useBoardStore(() => options)` | One store for the life of the component. The last change is saved when it goes away. |
| `useOpenBoard(store, id, { template? })` | Opens the board, or starts it from the template. Returns the store's state plus `ready`. |
| `useBoard(store)` | The whole state: `board`, `status`, `error`, `theirs`. Redraws on every change. |
| `useWidget(store, id)` | One widget. Redraws only when that widget changes. |
| `useBoardLayout(store, width, breakpoints?)` | `layout`, `cols` and `breakpoint` for this width, and `setLayout` for the grid's drag and resize events. |
| `useElementWidth()` | `[ref, width]`. Put the ref on an element without padding. |
| `useVisibleWidgets(layout, { rowHeight, gap }, overscan?)` | `[ref, ids]` of the widgets near the window, so heavy ones off screen can wait. |

Changes go straight to the store: `store.addWidget(...)`, `store.updateWidget(...)`, `store.resolveConflict("mine")`.

## Good to know

- **Board missing:** `ready && !board && status === "idle"`. A failed load is `ready` with status `error`.
- **A save that failed:** opening another board waits until the current one is saved, so edits are never dropped. Meanwhile `ready` is false and `status` says `error` or `conflict`: offer a retry with `store.flush()`, or `store.resolveConflict(...)`.
- **Closing the page:** the last change is sent when the page is hidden. The browser may cut off a slow request; `localStorage` always makes it.
- **Drag events:** pass `setLayout` to `onDragStop` and `onResizeStop`. `onLayoutChange` also fires when the grid tidies itself, which would save a layout the user never made.
- **Shared store:** to use one store in several places, make it once with `createBoardStore` and pass it down. A board that is already open is not loaded again; call `store.load(id)` for a fresh copy.
- **Server rendering:** width is `undefined` and no widget counts as visible until the browser has measured the page, so render a placeholder there.

## Work on it

```sh
pnpm test        # hooks, in happy-dom
pnpm run e2e     # the demo in Chromium, desktop and phone
```
