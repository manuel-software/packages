import { describe, expect, it } from "vitest";
import { allowed, proxyGithub } from "../server/github";
import { check, healthHandler } from "../server/health";
import { discover, merge, parseSites, sitesHandler } from "../server/sites";

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;
/** A fake fetch that records every call. */
function fake(handler: Handler) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    return handler(url, init);
  }) as typeof fetch;
  return { f, calls };
}
const ok = (body: unknown, headers: Record<string, string> = {}) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status: 200, headers });
const env = { GITHUB_TOKEN: "t0ken", STATUS_ORG: "acme", SITES_FILE: "acme/private:sites.yaml" };

const SITES_YAML = `
sites:
  - { repo: acme/notes, name: Notes, docs: https://notes.example.org/ }
  - { repo: acme/old, hide: true }
  - { repo: acme/alpha, name: Alpha app }
  - { repo: not a repo }
services:
  - { name: Analytics, url: https://stats.example.org/healthz }
  - { name: Bad, url: http://plain.example.org }
`;

describe("github proxy", () => {
  it("allows only the read paths the board uses", () => {
    for (const p of ["user", "rate_limit", "repos/a/b", "repos/a/b/pulls", "repos/a/b/branches/main", "repos/a/b/commits/abc1234/check-runs", "repos/a/b/pulls/3/reviews", "repos/a/b/deployments/9/statuses"])
      expect(allowed(p), p).toBe(true);
    for (const p of ["repos/a/b/contents/x", "orgs/a/repos", "user/repos", "repos/a/b/../c", "repos/a/b/actions/secrets", "graphql"]) expect(allowed(p), p).toBe(false);
  });

  it("adds the server token, keeps the query and passes the quota headers", async () => {
    const { f, calls } = fake(() => ok({ default_branch: "main" }, { "x-ratelimit-remaining": "4999", "x-ratelimit-limit": "5000", "x-ratelimit-reset": "1" }));
    const res = await proxyGithub(new Request("https://status.example.org/api/github?path=repos/acme/alpha/pulls&state=open&per_page=50"), env, f);
    expect(res.status).toBe(200);
    expect(res.headers.get("x-ratelimit-remaining")).toBe("4999");
    expect(calls[0].url).toBe("https://api.github.com/repos/acme/alpha/pulls?state=open&per_page=50");
    expect((calls[0].init?.headers as Record<string, string>).authorization).toBe("Bearer t0ken");
  });

  it("reads the path from the URL when there is no path parameter", async () => {
    const { f, calls } = fake(() => ok({}));
    await proxyGithub(new Request("https://status.example.org/api/github/repos/acme/alpha"), env, f);
    expect(calls[0].url).toBe("https://api.github.com/repos/acme/alpha");
  });

  it("refuses other paths and other methods without calling GitHub", async () => {
    const { f, calls } = fake(() => ok({}));
    expect((await proxyGithub(new Request("https://s/api/github?path=repos/acme/alpha/contents/secret"), env, f)).status).toBe(403);
    expect((await proxyGithub(new Request("https://s/api/github?path=user", { method: "POST" }), env, f)).status).toBe(405);
    expect(calls).toHaveLength(0);
  });
});

describe("sites", () => {
  it("parses the sites file and reports bad entries", () => {
    const file = parseSites(SITES_YAML);
    expect(file.sites.map((s) => s.repo)).toEqual(["acme/notes", "acme/old", "acme/alpha"]);
    expect(file.services).toEqual([{ name: "Analytics", url: "https://stats.example.org/healthz" }]);
    expect(file.problems).toHaveLength(2);
  });

  it("merges: the file renames, hides and adds; sites without a URL are left out", () => {
    const found = [
      { repo: "acme/alpha", docs: "https://alpha.example.org/", demo: "https://alpha.example.org/" },
      { repo: "acme/old", docs: "https://old.example.org/", demo: "https://old.example.org/" },
    ];
    const merged = merge(found, parseSites(SITES_YAML).sites);
    expect(merged).toEqual([
      { repo: "acme/alpha", name: "Alpha app", docs: "https://alpha.example.org/", demo: "https://alpha.example.org/" },
      { repo: "acme/notes", name: "Notes", docs: "https://notes.example.org/", demo: "https://notes.example.org/" },
    ]);
  });

  it("discovers public, live org repos: homepage must serve version.json", async () => {
    const { f } = fake((url) => {
      if (url.startsWith("https://api.github.com/orgs/acme/repos"))
        return ok([
          { full_name: "acme/alpha", name: "alpha", homepage: "https://alpha.example.org", archived: false, private: false, fork: false },
          { full_name: "acme/beta", name: "beta", homepage: "https://beta.example.org/", archived: false, private: false, fork: false },
          { full_name: "acme/gone", name: "gone", homepage: "https://gone.example.org/", archived: true, private: false, fork: false },
          { full_name: "acme/lib", name: "lib", homepage: null, archived: false, private: false, fork: false },
        ]);
      if (url === "https://alpha.example.org/version.json") return ok({ sha: "abc" });
      return new Response("no", { status: 404 });
    });
    const { sites } = await discover(env, f);
    expect(sites).toEqual([{ repo: "acme/alpha", docs: "https://alpha.example.org/", demo: "https://alpha.example.org/" }]);
  });

  it("the endpoint needs the token and answers with sites and service names only", async () => {
    expect((await sitesHandler(new Request("https://s/api/sites"), {}, fake(() => ok([])).f)).status).toBe(503);
    const { f } = fake((url) => (url.includes("/contents/") ? ok(SITES_YAML) : url.includes("/orgs/") ? ok([]) : new Response("", { status: 404 })));
    const body = await (await sitesHandler(new Request("https://s/api/sites"), env, f)).json();
    expect(body.sites.map((s: { repo: string }) => s.repo)).toEqual(["acme/notes"]); // alpha has no URL and was not discovered
    expect(body.services).toEqual(["Analytics"]);
    expect(JSON.stringify(body)).not.toContain("t0ken");
  });
});

describe("health", () => {
  it("up on 2xx/3xx with the response time, down on 5xx or no answer", async () => {
    const { f } = fake((url) => (url.includes("up") ? ok("fine") : url.includes("err") ? new Response("", { status: 502 }) : Promise.reject(new Error("refused"))));
    expect(await check(f, "A", "https://up.example.org")).toMatchObject({ up: true, status: 200 });
    expect(await check(f, "B", "https://err.example.org")).toMatchObject({ up: false, status: 502 });
    expect(await check(f, "C", "https://off.example.org")).toMatchObject({ up: false, status: 0 });
  });

  it("checks only the services from the sites file", async () => {
    const { f, calls } = fake((url) => (url.includes("/contents/") ? ok(SITES_YAML) : ok("fine")));
    const body = await (await healthHandler(new Request("https://s/api/health?url=https://evil.example.org"), env, f)).json();
    expect(body.services.map((s: { name: string }) => s.name)).toEqual(["Analytics"]);
    expect(calls.map((c) => c.url)).not.toContain("https://evil.example.org");
  });
});
