// Which repos and services the board shows.
// 1. Discovery: every public, unarchived repo in the org whose homepage serves
//    version.json. Publishing a repo the usual way puts it on the board.
// 2. The private sites file adds what discovery can't see (private repos,
//    services) and can rename or hide a discovered repo.
import { parse } from "yaml";
import { type Env, type Fetch, gh, json, timed } from "./env";

export interface Site {
  repo: string; // owner/name on GitHub
  name?: string;
  demo?: string;
  docs?: string;
  hide?: boolean;
}
export interface Service {
  name: string;
  url: string; // health URL: up when it answers 2xx or 3xx
}
export interface SitesFile {
  sites: Site[];
  services: Service[];
}

const https = (u: unknown): u is string => typeof u === "string" && /^https:\/\/[^\s]+$/.test(u);
const slash = (u: string) => (u.endsWith("/") ? u : `${u}/`);

/** Parse and check a sites file. Bad entries are dropped, with a reason. */
export function parseSites(text: string): SitesFile & { problems: string[] } {
  const raw = (parse(text) ?? {}) as { sites?: unknown; services?: unknown };
  const problems: string[] = [];
  const sites: Site[] = [];
  for (const s of (Array.isArray(raw.sites) ? raw.sites : []) as Record<string, unknown>[]) {
    if (typeof s?.repo !== "string" || !/^[\w.-]+\/[\w.-]+$/.test(s.repo)) {
      problems.push(`site ${JSON.stringify(s?.repo)}: repo must look like owner/name`);
      continue;
    }
    for (const k of ["demo", "docs"] as const)
      if (s[k] !== undefined && !https(s[k])) problems.push(`site ${s.repo}: ${k} must be an https URL`);
    sites.push({
      repo: s.repo,
      name: typeof s.name === "string" ? s.name : undefined,
      demo: https(s.demo) ? s.demo : undefined,
      docs: https(s.docs) ? s.docs : undefined,
      hide: s.hide === true,
    });
  }
  const services: Service[] = [];
  for (const s of (Array.isArray(raw.services) ? raw.services : []) as Record<string, unknown>[]) {
    if (typeof s?.name !== "string" || !https(s.url)) {
      problems.push(`service ${JSON.stringify(s?.name)}: needs a name and an https url`);
      continue;
    }
    services.push({ name: s.name, url: s.url });
  }
  return { sites, services, problems };
}

/** Read the private sites file ("owner/repo:path") through the GitHub API. */
export async function readSitesFile(env: Env, f: Fetch): Promise<SitesFile & { problems: string[] }> {
  const spec = env.SITES_FILE?.trim();
  if (!spec) return { sites: [], services: [], problems: [] };
  const m = spec.match(/^([\w.-]+\/[\w.-]+):(.+)$/);
  if (!m) return { sites: [], services: [], problems: ["SITES_FILE must look like owner/repo:path/to/sites.yaml"] };
  const res = await gh(env, f, `repos/${m[1]}/contents/${m[2]}`, "application/vnd.github.raw+json");
  if (!res.ok) return { sites: [], services: [], problems: [`sites file: HTTP ${res.status}`] };
  return parseSites(await res.text());
}

type GhRepo = { full_name: string; name: string; homepage: string | null; archived: boolean; private: boolean; fork: boolean };

/** Public org repos whose homepage serves version.json. */
export async function discover(env: Env, f: Fetch): Promise<{ sites: Site[]; problems: string[] }> {
  const org = env.STATUS_ORG?.trim() || "manuel-software";
  const repos: GhRepo[] = [];
  for (let page = 1; page <= 5; page++) {
    const res = await gh(env, f, `orgs/${org}/repos?type=public&per_page=100&page=${page}`);
    if (!res.ok) return { sites: [], problems: [`discovery: HTTP ${res.status} listing ${org}`] };
    const batch = (await res.json()) as GhRepo[];
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  const candidates = repos.filter((r) => !r.archived && !r.private && https(r.homepage));
  const checked = await Promise.all(
    candidates.map(async (r) => {
      const home = slash(r.homepage!);
      try {
        const { res } = await timed(f, new URL("version.json", home).href, 4000);
        return res.ok ? { repo: r.full_name, docs: home, demo: home } : null;
      } catch {
        return null;
      }
    }),
  );
  return { sites: checked.filter((s): s is NonNullable<typeof s> => !!s), problems: [] };
}

/** Discovered sites with the private file applied: its entries win, hide removes. */
export function merge(found: Site[], file: Site[]): Site[] {
  const byRepo = new Map(found.map((s) => [s.repo.toLowerCase(), s]));
  for (const s of file) {
    const key = s.repo.toLowerCase();
    if (s.hide) {
      byRepo.delete(key);
      continue;
    }
    const base = byRepo.get(key);
    byRepo.set(key, { ...base, ...Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined)), repo: base?.repo ?? s.repo });
  }
  return [...byRepo.values()]
    .filter((s) => s.demo || s.docs)
    .map(({ hide: _hide, ...s }) => ({ ...s, demo: s.demo ?? s.docs }))
    .sort((a, b) => (a.name ?? a.repo.split("/")[1]).localeCompare(b.name ?? b.repo.split("/")[1]));
}

export async function sitesHandler(_req: Request, env: Env, f: Fetch = fetch): Promise<Response> {
  if (!env.GITHUB_TOKEN) return json({ message: "GITHUB_TOKEN is not set" }, { status: 503 });
  const [found, file] = await Promise.all([discover(env, f), readSitesFile(env, f)]);
  return json(
    { sites: merge(found.sites, file.sites), services: file.services.map((s) => s.name), problems: [...found.problems, ...file.problems] },
    { cache: "private, max-age=300" },
  );
}
