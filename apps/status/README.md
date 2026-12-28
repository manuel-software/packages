# Status board

One private page that shows every manuel.software site: the version it serves, whether that is the
head of the default branch, CI on that branch, the last deploy, and the open pull or merge requests
with their review state, check dots, age, comments and author. Works with GitHub, GitLab and
Forgejo or Gitea, hosted or self-hosted.

It will live at `status.manuel.software`, behind a login. The plan (move here, discovery, server
side tokens, hosting, visitors) is in [ADR repo/0005](../../docs/adr/repo/0005-private-apps-in-apps.md)
and the steps below.

## Data

This repo is public, so it holds code only. The repos and the Updates feed come from files given
at build time:

```sh
SITES=/path/to/sites.yaml UPDATES=/path/to/updates.yaml pnpm --filter @manuel-software/status build
```

```yaml
# sites.yaml
sites:
  - { repo: owner/name, name: Optional label, demo: https://name.example.org/demo/, docs: https://name.example.org/ }
```

Every site must serve `version.json` (`{version, sha, built}`) for its live state. Without `SITES`
the board starts empty and repos are added in the page.

## Columns

| Column | Source |
| --- | --- |
| `live = head` / `behind` / `deploying` / `down` | the site's `version.json` compared with the default branch head |
| CI dots next to `main@sha` | GitHub check runs, GitLab pipeline jobs, Forgejo/Gitea commit statuses |
| Deploy sha | last `github-pages` deployment and its status (GitHub only) |
| PR rows | open PRs/MRs: draft, needs-review, approved or changes, one dot per check, age, comments |

The board opens compact (one line per repo); tap a row to expand it. `?view=full`, `?q=<filter>`
and `?add=<repo url>&demo=<site url>` work as links. Tokens are, for now, one per host in this
browser's `localStorage`; they move to the server in step 3.

## Develop

```sh
pnpm --filter @manuel-software/status test     # fixture build + Playwright, every host mocked
pnpm --filter @manuel-software/status serve    # http://localhost:8010
```

Tests run on desktop, Pixel 7 and iPhone 14 against `e2e/fixtures/`. `SITE_URL=<live url>` runs
them against a deploy, `EXPECT_SHA` checks the deployed commit.

## Steps

1. Move the board here, on `@manuel-software/tokens`, tests green. **Done.**
2. Repos found by discovery (org repos whose homepage serves `version.json`) plus a private `sites.yaml`.
3. Server functions hold the tokens and run the checks; the in-page token form goes away.
4. Deploy to `status.manuel.software` with a login on every deployment.
5. Visitors per site once the self-hosted analytics run.
