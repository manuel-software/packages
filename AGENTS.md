# AGENTS.md

- Bun workspaces, `packages/*`. Run `bun run test` before every commit; it builds then tests.
- `packages/tokens/dist/` is generated. Change `src/` (the design system's `tokens.json` stays verbatim in `src/design-system.json`) and rebuild.
- Every package must install with npm, pnpm and Bun: `scripts/check-consumer.sh <tool>`.
- Decisions go in `docs/adr/<topic>/NNNN-<slug>.md` (Nygard) with a row in `docs/adr/README.md`.
- Commit titles carry the Linear key (`MAN-130: ...`); PR bodies have Summary, Validation, Tracker (`Closes MAN-n`).
- No em-dashes in prose.
