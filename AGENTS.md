# AGENTS.md

- pnpm workspaces + Turborepo, `packages/*`. Run `pnpm run check` (build, typecheck, test) before every commit.
- `packages/tokens/dist/` is generated. Change `src/` (the design system's `tokens.json` stays verbatim in `src/design-system.json`) and rebuild.
- Every package must install with npm, pnpm and Bun (no tool-specific code in what ships): `scripts/check-consumer.sh <tool>`.
- Decisions go in `docs/adr/<topic>/NNNN-<slug>.md` (Nygard) with a row in `docs/adr/README.md`.
- Commit titles carry the Linear key (`MAN-130: ...`); PR bodies have Summary, Validation, Tracker (`Closes MAN-n`).
- No em-dashes in prose.
