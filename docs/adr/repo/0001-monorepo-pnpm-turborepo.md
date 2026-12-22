# repo/0001: One pnpm + Turborepo monorepo for every shared package

## Status

Accepted, 2026-12-20; pnpm reconfirmed over Bun on 2026-12-22. Linear MAN-130, MAN-131.

## Context

Reusable pieces come from school v2 work and from the manuel.software business: tokens first, then TypeScript and UI pieces (for example the canvas capture and grid libraries in the pipeline repo), later backend, infra and AI pieces. They depend on each other; in separate repos every change means publish, bump, publish again.

## Decision

`manuel-software/packages` holds every shared package under `packages/`. pnpm workspaces link them locally; Turborepo builds, typechecks and tests only what changed, in order. Tests use Vitest. Every package must install with npm, pnpm and Bun, checked in CI by `scripts/check-consumer.sh`.

## Consequences

- A token change and the code using it land in one pull request; one CI and release flow.
- Consumers still install packages one by one, with whatever tool their repo uses.
