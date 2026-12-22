# packages

Shared packages for manuel.software projects, published to npm under the `@manuel-software` scope. Anything that repeats across projects ends up here and keeps growing.

| Package | What |
| --- | --- |
| [`@manuel-software/tokens`](packages/tokens) | Design tokens: colours, type, spacing, radius, slides, charts, logos, icons |

## Work on it

Needs [Bun](https://bun.sh) (version in `package.json` `packageManager`).

```sh
bun install
bun run test      # build every package, then bun test
scripts/check-consumer.sh npm   # pack and install like a consumer (npm, pnpm or bun)
```

## Add a package

1. `packages/<name>/` with a `package.json` named `@manuel-software/<name>`, `"version": "0.1.0"`, `"license": "MIT"`, `publishConfig.access: "public"`, and `build` and `prepack` scripts.
2. Tests in `packages/<name>/test/*.test.ts` (`bun test`).
3. A row in the table above, and an ADR in `docs/adr/` if it is a new kind of package.

## Release

Bump the package version on `main`, then push a tag `<name>-v<version>` (for example `tokens-v0.1.0`). The release workflow tests and runs `npm publish` with npm trusted publishing: no token.

## Decisions

[docs/adr](docs/adr/README.md).

## Licence

MIT.
