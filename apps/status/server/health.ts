// Up or down for each service in the private sites file. The URLs come only
// from that file, never from the request, so this can't be used to probe
// other addresses.
import { type Env, type Fetch, json, timed } from "./env";
import { readSitesFile } from "./sites";

export interface Health {
  name: string;
  url: string;
  up: boolean;
  status: number; // 0 when unreachable or timed out
  ms: number;
}

export async function check(f: Fetch, name: string, url: string, timeoutMs = 5000): Promise<Health> {
  try {
    const { res, ms } = await timed(f, url, timeoutMs, { method: "GET", headers: { "user-agent": "manuel-software-status" } });
    return { name, url, up: res.status < 400, status: res.status, ms };
  } catch {
    return { name, url, up: false, status: 0, ms: timeoutMs };
  }
}

export async function healthHandler(_req: Request, env: Env, f: Fetch = fetch): Promise<Response> {
  const file = await readSitesFile(env, f);
  const services = await Promise.all(file.services.map((s) => check(f, s.name, s.url)));
  return json({ services, checkedAt: new Date().toISOString() }, { cache: "private, max-age=30" });
}
