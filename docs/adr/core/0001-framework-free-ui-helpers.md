# core/0001: Framework-free helpers for server-rendered apps

## Status

Accepted, 2026-12-29.

## Context

secure-photobooth renders its pages on the server and adds a little JavaScript on top: forms that post in the background, field checks with a hint under each field, a notice line, and a gallery that loads the next page as you scroll. The next web apps (the recipe app, a status board, client sites) need the same pieces. The original code is written for one app: it knows its routes, its markup and its test ids, and it is part of a graded project that stays private as submitted. The camera already moved to `@manuel-software/capture`.

## Decision

`@manuel-software/core` holds those pieces, rewritten in TypeScript as generic helpers, not copied:

- `enhanceForm`, `formBody`: post a form with `fetch` and hand over the JSON reply; a normal post when anything fails.
- `check` and rules, `bindChecks`, `showProblems`: the same rules on the server and in the browser, shown through `aria-invalid` and `aria-describedby` hints.
- `notify`: notices in one live region, text only.
- `pager`: "Load more" over server-rendered pages, by click or scroll, one page at a time, no doubles.
- `core.css`: `ms-` classes on top of the tokens' CSS variables, with light-theme fallbacks.

Progressive enhancement is the rule: every helper takes markup that already works with JavaScript off. No framework, no dependencies, no camera. Things a second app has not needed yet (a modal, a router, a data layer) stay out until one does.

## Consequences

- Plain pages, Vue and React can all use it; frameworks with their own forms may only want `check` and the CSS.
- The package has a demo page and Playwright tests in CI (`pnpm --filter @manuel-software/core e2e`), outside `test` so the release workflow needs no browser.
- secure-photobooth keeps its own code: it has a no-libraries rule, and the graded version stays as it was.
- The core package depends on nothing, so it uses the tokens only through CSS variables.
