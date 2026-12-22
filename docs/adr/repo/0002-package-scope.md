# repo/0002: One scope for every shared package

## Status

Accepted, 2026-12-21 (`@msw` was proposed on 2026-12-20 and was taken). Linear MAN-130.

## Context

The school plan named `@msw/core`; the tokens were discussed as `@manuel-software/tokens`. Two scopes would split one family.

## Decision

All shared packages use `@manuel-software` (`@manuel-software/tokens`, `@manuel-software/core`, ...), matching the GitHub organisation and the npm organisation `manuel-software`. The brand and domain stay manuel.software; only the org and the scope use a hyphen, because they can't contain a dot.

## Consequences

One import prefix across school and business work.
