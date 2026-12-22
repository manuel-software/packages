# repo/0001: One Bun workspaces monorepo for every shared package

## Status

Accepted, 2026-12-22. Replaces the 2026-12-20 draft "One pnpm + Turborepo monorepo". Linear MAN-130, MAN-131.

## Context

Reusable pieces come from school v2 work and from the manuel.software business: tokens first, then TypeScript and UI pieces (for example the canvas capture and grid libraries in the pipeline repo), later backend, infra and AI pieces. They depend on each other; in separate repos every change means publish, bump, publish again. The draft picked pnpm + Turborepo. Manuel asked for Bun on 2026-12-22.

## Decision

`manuel-software/packages` holds every shared package under `packages/`. Bun workspaces link them; `bun test` runs the tests; `bun run --filter '*' build` builds them. No Turborepo until build times or package count need it. Publishing uses the npm CLI (see repo/0003). Every package must install with npm, pnpm and Bun, checked in CI by `scripts/check-consumer.sh`.

## Consequences

- One tool for install, scripts and tests; no Vitest or Turborepo dependency.
- Existing repos keep npm or pnpm; nothing Bun-specific ships in a package.
- Adding Turborepo later is a root-level change only.
