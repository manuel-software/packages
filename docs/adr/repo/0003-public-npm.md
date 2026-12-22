# repo/0003: Publish to public npm with trusted publishing

## Status

Accepted, 2026-12-22. Supersedes the 2026-12-20 draft "Publish to GitHub Packages, not npm". Linear MAN-131.

## Context

GitHub Packages' npm registry needs a token to install, even for public packages. Every consumer (public repos, their CI, Vercel builds) would need an `.npmrc` line and a classic token with `read:packages`. npm trusted publishing (OIDC from GitHub Actions) publishes with no stored token, but only to a package that already exists. Bun's `publish` does not do the OIDC exchange.

## Decision

Packages publish to the public npm registry under the `manuel-software` npm organisation. A tag `<package>-v<version>` runs `.github/workflows/release.yml`, which tests and runs `npm publish` (npm 11.5.1+) with trusted publishing and provenance. The first version of each package is published once by hand, then its trusted publisher is set on npmjs.com.

## Consequences

- Consumers install with no token and no `.npmrc`.
- No publish secret in the repo.
- Each new package needs one manual first publish.
