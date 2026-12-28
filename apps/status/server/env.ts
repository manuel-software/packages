// What the server side reads from its environment. Nothing here is ever sent
// to the browser: the board only gets the results.
export interface Env {
  /** Fine-grained, read-only GitHub token (metadata, contents, actions, pull requests, deployments). */
  GITHUB_TOKEN?: string;
  /** Org whose repos are discovered. */
  STATUS_ORG?: string;
  /** Private sites file on GitHub: "owner/repo:path/to/sites.yaml" (read with the same token). */
  SITES_FILE?: string;
}

export type Fetch = typeof fetch;

export const json = (body: unknown, init: ResponseInit & { cache?: string } = {}) =>
  new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { "content-type": "application/json", "cache-control": init.cache ?? "private, no-store", ...(init.headers as Record<string, string>) },
  });

/** GET a GitHub API path with the server token. */
export function gh(env: Env, f: Fetch, path: string, accept = "application/vnd.github+json") {
  const headers: Record<string, string> = { accept, "x-github-api-version": "2022-11-28", "user-agent": "manuel-software-status" };
  if (env.GITHUB_TOKEN) headers.authorization = `Bearer ${env.GITHUB_TOKEN}`;
  return f(`https://api.github.com/${path.replace(/^\/+/, "")}`, { headers });
}

/** fetch with a timeout, so one slow site can't hold the page. */
export async function timed(f: Fetch, url: string, ms: number, init: RequestInit = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  const start = Date.now();
  try {
    const res = await f(url, { ...init, signal: ctrl.signal, redirect: "follow" });
    return { res, ms: Date.now() - start };
  } finally {
    clearTimeout(t);
  }
}
