# repo/0004: Copy-in templates live beside the packages

## Status

Accepted, 2026-12-24.

## Context

The docs site (Fumadocs, the manuel.software design system, link previews, Playwright checks and the Pages workflow) is the same in every project repo. Its template used to sit in a private pipeline repo, so public repos pointed at a source nobody could read. The `website/` folder is identical across more than a dozen repos, but each repo still needs its own `site.config.ts`, pages and workflow, so it can't be a plain npm dependency yet.

## Decision

Templates that a project copies in, rather than imports, live in `templates/<name>/` in this repo. They are not workspace packages and are not published. They import the published packages (the docs site uses `@manuel-software/tokens`). The first one is `templates/docs-site`, with a subdomain of manuel.software as the default address.

## Consequences

- Public repos can link to the template they were made from.
- A fix to the template still has to be copied into each repo. The next step is a docs-site preset package that repos import, leaving only `site.config.ts` and pages in the repo.
- `pnpm` and Turborepo ignore `templates/`, so the template keeps its own lockfile.
