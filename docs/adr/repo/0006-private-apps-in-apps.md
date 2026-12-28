# Private apps live in `apps/`, beside the packages

Date: 2026-12-28

## Status

Accepted

## Context

The status board (`@manuel-software/status`) is a web page, not a library: nobody installs it,
it is deployed. It reuses `@manuel-software/tokens` and the same TypeScript, test and CI setup as
the packages, so it belongs in this repo. This repo is public, but the board shows private repos
and visitor numbers, so its data must never sit here.

## Decision

Deployable apps live in `apps/<name>`, as private workspace packages (`"private": true`), never
published to npm. They depend on the packages with `workspace:*`. Their data (repo lists, feeds,
tokens) comes from environment variables or files given at build or run time, never from this
repo; tests use fixtures under `e2e/fixtures/`. `pnpm run check` builds and tests them with the
rest. The npm, pnpm and Bun install check covers only what ships, so apps are left out of it.

## Consequences

- One `pnpm run check` covers packages and apps; CI installs Chromium for the apps' Playwright tests.
- An app can be deployed from this repo with its root directory set to `apps/<name>`.
- Anything personal stays outside: a fixture with real names or a token in a test is a bug.
