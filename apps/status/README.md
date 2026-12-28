# Status board

One private page that shows every manuel.software site: the version it serves, whether that is the
head of the default branch, CI on that branch, the last deploy, and the open pull or merge requests
with their review state, check dots, age, comments and author. Works with GitHub, GitLab and
Forgejo or Gitea, hosted or self-hosted.

It will live at `status.manuel.software`, behind a login. The plan (move here, discovery, server
side tokens, hosting, visitors) is in [ADR repo/0006](../../docs/adr/repo/0006-private-apps-in-apps.md)
and the steps below.

## Two modes

**Server mode** (the deploy): the page finds `api/` and asks it for everything.

| Endpoint | What it does |
| --- | --- |
| `api/sites` | Repos to show: every public, unarchived repo in `STATUS_ORG` whose homepage serves `version.json`, merged with the private sites file (`SITES_FILE`), which adds private repos, renames or hides. |
| `api/github/<path>` | Read-only GitHub proxy with the server token. Only the GET paths the board uses are allowed. |
| `api/health` | Up or down and response time for each service in the sites file (URLs only from that file). |

Environment (Vercel project settings, never in this repo):

| Variable | Example |
| --- | --- |
| `GITHUB_TOKEN` | fine-grained, read-only: metadata, contents, actions, pull requests, deployments |
| `STATUS_ORG` | `manuel-software` (default) |
| `SITES_FILE` | `owner/private-repo:path/to/sites.yaml` |

The handlers in `server/` take a `Request` and return a `Response`, so they run on any host;
`api/*.ts` are the Vercel wrappers. The whole board sits behind the host's login.

**Static mode** (`pnpm serve`, or any static host): no `api/`, so the repos come from a file
given at build time and tokens stay in the browser:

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

The **Updates** tab only shows when an `UPDATES` file was given at build time.

The board opens compact (one line per repo); tap a row to expand it. `?view=full`, `?q=<filter>`
and `?add=<repo url>&demo=<site url>` work as links. In static mode, tokens are one per host in
this browser's `localStorage`.

## Develop

```sh
pnpm --filter @manuel-software/status test     # fixture build, server unit tests (vitest), Playwright with every host mocked
pnpm --filter @manuel-software/status serve    # http://localhost:8010
```

Tests run on desktop, Pixel 7 and iPhone 14 against `e2e/fixtures/`. `SITE_URL=<live url>` runs
them against a deploy, `EXPECT_SHA` checks the deployed commit.

## Steps

1. Move the board here, on `@manuel-software/tokens`, tests green. **Done.**
2. Repos found by discovery (org repos whose homepage serves `version.json`) plus a private `sites.yaml`. **Done.**
3. Server functions hold the GitHub token and check the services. **Done.**
4. Deploy to `status.manuel.software` with a login on every deployment.
5. Visitors per site once the self-hosted analytics run.
