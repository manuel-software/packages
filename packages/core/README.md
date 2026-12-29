# @manuel-software/core

The small pieces every server-rendered web app ends up writing: forms that post without a reload, field checks with a hint under each field, notices, and a gallery that loads more as you scroll. No framework, no dependencies, and every page still works with JavaScript off. It grew out of [secure-photobooth](https://github.com/manuel-software/secure-photobooth); the camera is its own package, [`@manuel-software/capture`](../capture).

![A signup form with three fields marked wrong, on a phone](https://raw.githubusercontent.com/manuel-software/packages/main/packages/core/docs/signup-phone-light.png)

## Install

```sh
npm install @manuel-software/core   # or: pnpm add / bun add
```

```ts
import "@manuel-software/core/core.css"; // or <link rel="stylesheet" href=".../dist/core.css">
```

The styles use the [`@manuel-software/tokens`](../tokens) variables when the page has them, and the light theme's values when it doesn't. Every class starts with `ms-`, so nothing changes until you use one.

## Forms and checks

```html
<form class="ms-form" method="post" action="/signup">
  <label class="ms-field">Username <input name="username" aria-describedby="username-hint"></label>
  <p class="ms-hint" id="username-hint">Letters, numbers and _ only.</p>
  <button>Sign up</button>
</form>
```

```ts
import { bindChecks, enhanceForm, notify, password, username, email } from "@manuel-software/core";

const form = document.querySelector("form")!;
bindChecks(form, { username: username(), email: email(), password: password() });
enhanceForm<{ email: string }>(form, {
  onReply: (r) => notify(`Check ${r.email} for the link.`, { tone: "success" }),
  onError: (e) => notify(e.message, { tone: "error" }),
});
```

- `bindChecks` checks a field when the visitor leaves it, and stops a submit with problems: the field gets `aria-invalid`, its hint (the element in `aria-describedby`) shows the message in red, and the first bad field gets the focus. Keep checking on the server: this only saves a round trip.
- `check(values, schema)` runs the same rules anywhere, a Node server included. `showProblems(form, problems)` shows the server's answer the same way.
- `enhanceForm` posts the form with `fetch` and hands the JSON reply to `onReply`. Without `onError`, a failed post falls back to a normal one. `extra` adds fields to the background post only, so the server can answer it with JSON.

| Rule | Passes |
| --- | --- |
| `username(max = 32)` | letters, numbers and `_`, up to `max` |
| `email()` | something@something.dot |
| `password(min = 8)` | `min` characters with a letter and a number |
| `required(msg?)`, `minLength(n)`, `maxLength(n)`, `pattern(re, msg)` | build your own |

A rule is a function from the value to a message, or `null` when it passes.

## Notices

```ts
const close = notify("Saved.");                       // goes after 5 seconds
notify("The server is not answering.", { tone: "error" }); // stays until closed
```

Tones: `info`, `success`, `warning`, `error`. Notices are read out by screen readers, stack at the bottom of the screen, and take text only (never HTML).

## Gallery and "Load more"

![Eight pictures in three columns, all pages loaded, dark theme](https://raw.githubusercontent.com/manuel-software/packages/main/packages/core/docs/gallery-desktop-dark.png)

```html
<ul class="ms-gallery" id="gallery">
  <li class="ms-card" data-key="41"><img class="ms-card-photo" src="/p/41.jpg" alt=""><div class="ms-card-body">…</div></li>
</ul>
<a class="ms-pager" id="more" href="/gallery?page=2">Load more</a>
```

```ts
pager({ list: gallery, link: more, onAdd: (items) => items.forEach(bindLikes) });
```

The link opens the next page when JavaScript is off. With it, the next page's items are added under the list, by a click or by scrolling to the link, one page at a time. The server's page has the items and an `<a rel="next">` to the page after; without one, the pager says it's done. An item already shown (same `data-key`, or the same first picture) is skipped, so new uploads between pages don't show twice. The page must come from your own server; scripts in it never run.

## Licence

MIT.
