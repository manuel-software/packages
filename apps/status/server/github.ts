// Read-only GitHub proxy: the browser asks /api/github/<path>, the server adds
// its token. Only the GET calls the board makes are allowed, so the token
// can't be used for anything else through here.
import { type Env, type Fetch, gh, json } from "./env";

const NAME = "[\\w.-]+";
const ALLOWED = new RegExp(
  `^(user|rate_limit|repos/${NAME}/${NAME}(/(branches/[^/?#]+|pulls|issues|deployments|deployments/\\d+/statuses|commits/[0-9a-f]{7,40}/check-runs|pulls/\\d+/reviews))?)$`,
);

export const allowed = (path: string) => ALLOWED.test(path) && !path.includes("..");

export async function proxyGithub(req: Request, env: Env, f: Fetch = fetch): Promise<Response> {
  if (req.method !== "GET") return json({ message: "method not allowed" }, { status: 405 });
  const url = new URL(req.url);
  const path = (url.searchParams.get("path") ?? url.pathname.replace(/^\/api\/github\/?/, "")).replace(/^\/+|\/+$/g, "");
  if (!allowed(path)) return json({ message: "path not allowed" }, { status: 403 });
  const query = new URLSearchParams(url.search);
  query.delete("path");
  const qs = query.toString();
  const res = await gh(env, f, qs ? `${path}?${qs}` : path);
  const headers: Record<string, string> = { "content-type": "application/json", "cache-control": "private, max-age=30" };
  for (const h of ["x-ratelimit-limit", "x-ratelimit-remaining", "x-ratelimit-reset"]) {
    const v = res.headers.get(h);
    if (v !== null) headers[h] = v;
  }
  return new Response(await res.text(), { status: res.status, headers });
}
