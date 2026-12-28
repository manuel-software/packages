# @manuel-software/widget-layouts

Customisable screens made of widgets: users pick a template, drag and resize widgets, change their settings, and find it all the way they left it. This package is the model behind that, with no dependencies and no framework:

- **Grid maths**: move, resize, compact, find a free spot, derive phone layouts from desktop ones.
- **Widget registry**: each kind of widget declares its default size, limits and settings.
- **Templates**: starting arrangements as plain JSON; users can save their own board as one.
- **Boards**: everything a user customised, versioned, ready to store as JSON.
- **Storage you can swap**: `localStorage`, memory, or your own server through a tiny REST contract, with a matching server handler.
- **A store with autosave** and conflict handling when two tabs or devices edit the same board.

Drawing the grid is left to a grid component you already like. The layout items use the field names most of them share (`i`, `x`, `y`, `w`, `h`), so they plug straight into [grid-layout-plus](https://grid-layout-plus.netlify.app/) (Vue), react-grid-layout and similar.

## Install

```sh
npm install @manuel-software/widget-layouts
```

## In 30 lines

```ts
import {
  breakpointFor,
  createBoardStore,
  createRegistry,
  defineWidget,
  layoutFor,
  localStorageAdapter,
  type Template,
} from "@manuel-software/widget-layouts";

const registry = createRegistry([
  defineWidget({
    type: "chart",
    title: "Price chart",
    defaultSize: { w: 6, h: 4 },
    minSize: { w: 3, h: 2 },
    defaults: { symbol: "BTC-USD", interval: "1m" },
  }),
  defineWidget({ type: "notes", title: "Notes", defaultSize: { w: 4, h: 2 }, defaults: { text: "" } }),
]);

const starter: Template = {
  id: "starter",
  name: "Starter",
  widgets: [{ key: "chart", type: "chart" }, { key: "notes", type: "notes" }],
  layouts: { lg: [{ key: "chart", x: 0, y: 0, w: 8, h: 6 }, { key: "notes", x: 8, y: 0, w: 4, h: 3 }] },
};

const store = createBoardStore({ storage: localStorageAdapter(), registry });
(await store.load("home")) ?? store.createFromTemplate(starter, { id: "home" });

const breakpoint = breakpointFor(window.innerWidth);
const layout = layoutFor(store.getState().board!, breakpoint); // hand this to your grid
// When the grid reports a change: store.setLayout(breakpoint, newLayout). It saves itself.
```

## With grid-layout-plus (Vue)

```vue
<script setup lang="ts">
import { GridLayout } from "grid-layout-plus";
import { onBeforeUnmount, ref } from "vue";
import { breakpointFor, defaultBreakpoints, layoutFor, type BoardState, type Layout } from "@manuel-software/widget-layouts";
import { store } from "./board-store"; // the store from above

const breakpoint = breakpointFor(window.innerWidth);
const cols = defaultBreakpoints[breakpoint]!.cols;
const board = ref(store.getState().board);
// The grid moves items in place, so it gets its own copy of the layout.
const layout = ref<Layout>([]);
const show = (state: BoardState) => {
  board.value = state.board;
  layout.value = state.board ? structuredClone(layoutFor(state.board, breakpoint)) : [];
};
show(store.getState());
const stop = store.subscribe((state) => {
  if (state.board?.layouts !== board.value?.layouts || state.board?.widgets !== board.value?.widgets) show(state);
});
onBeforeUnmount(() => {
  stop();
  void store.flush();
});
</script>

<template>
  <GridLayout v-model:layout="layout" :col-num="cols" :row-height="40" @layout-updated="(next: Layout) => store.setLayout(breakpoint, next)">
    <template #item="{ item }">
      <!-- draw board.widgets[item.i] by its type -->
    </template>
</template>
```

In React, `useSyncExternalStore(store.subscribe, store.getState)` gives the same state.

## Storage

Pick one, or write your own: an adapter is four async methods (`list`, `load`, `save`, `remove`).

```ts
localStorageAdapter({ prefix: "my-app" }); // in the browser
memoryStorage(); // tests, demos
httpStorage({ baseUrl: "/api", headers: async () => ({ authorization: `Bearer ${await token()}` }) });
```

`httpStorage` talks to four routes. `@manuel-software/widget-layouts/server` answers them as a web-standard `(Request) => Response` handler (Node 18+, Bun, Deno, Vercel, Cloudflare, Hono), on top of any adapter, for example a database one:

| Route | Answer |
| --- | --- |
| `GET /boards` | Summaries: `id`, `name`, `revision`, `updatedAt` |
| `GET /boards/:id` | The board, or 404 |
| `PUT /boards/:id` | The saved board, or 409 with `{ current }` when it changed elsewhere |
| `DELETE /boards/:id` | 204 |

```ts
import { createBoardHandler } from "@manuel-software/widget-layouts/server";

const handle = createBoardHandler({ basePath: "/api", storage: (request) => myDatabaseStorage(userFrom(request)) });
```

The handler checks every board it receives, but who may read or write which board is your app's job: check the user before calling it.

## Saving and conflicts

Each save sends the revision the board was loaded at. If another tab or device saved in between, the save fails with `ConflictError` and the store's status turns to `conflict`, holding both versions (`board` and `theirs`). Edits keep working locally; nothing is saved until `store.resolveConflict("mine" | "theirs")`.

## Changing widgets later

Stored boards outlive code. `parseBoard` runs whenever a board is read: widgets whose type is no longer registered are dropped, saved settings get any new defaults and pass through the definition's `parse`, and `migrations` upgrade older board versions.

## Licence

MIT
