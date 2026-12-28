// Build the board into dist/: one index.html with the app and the design tokens
// inlined, the default repos, icons and version.json (the board tracks itself
// like every other site).
//   SITES=path/to/sites.yaml UPDATES=path/to/updates.yaml node build.mjs
//   node build.mjs --fixtures   (test build: e2e/fixtures/*.yaml)
// No repo list or updates live in this public repo: without SITES the board
// starts empty and repos are added in the page.
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { parse } from "yaml";

const fixtures = process.argv.includes("--fixtures");
const SITE_URL = (process.env.SITE_URL ?? "https://status.manuel.software").replace(/\/$/, "");
const OWNER = process.env.OWNER ?? "manuel-software";
const SITES = fixtures ? "e2e/fixtures/sites.yaml" : process.env.SITES;
const UPDATES = fixtures ? "e2e/fixtures/updates.yaml" : process.env.UPDATES;
const read = (file, key) => {
  if (!file) return [];
  if (!existsSync(file)) throw new Error(`${file} not found`);
  const list = parse(readFileSync(file, "utf8"))?.[key] ?? [];
  if (!Array.isArray(list)) throw new Error(`${file}: ${key} must be a list`);
  return list;
};

// Default repos. Each entry: repo (owner/name on GitHub), optional name, demo, docs.
const seeds = read(SITES, "sites").map((s, i) => {
  if (!/^[\w.-]+\/[\w.-]+$/.test(s.repo ?? "")) throw new Error(`sites entry ${i + 1}: repo must look like owner/name`);
  if (!(s.demo || s.docs)) throw new Error(`sites entry ${s.repo}: needs demo or docs`);
  return { provider: "github", origin: "https://github.com", path: s.repo, name: s.name ?? s.repo.split("/")[1], demoUrl: s.demo ?? s.docs, docsUrl: s.docs };
});

// Product updates feed: validated here so a bad entry fails the build.
const KINDS = ["standard", "extend", "fix", "library", "pipeline", "housekeeping"];
const updates = read(UPDATES, "updates");
const seen = new Set();
for (const u of updates) {
  const where = `updates.yaml entry ${u.id ?? "(no id)"}`;
  for (const k of ["id", "date", "title", "summary", "kind"]) if (!u[k]) throw new Error(`${where}: missing ${k}`);
  if (seen.has(u.id)) throw new Error(`${where}: duplicate id`);
  seen.add(u.id);
  if (!KINDS.includes(u.kind)) throw new Error(`${where}: kind must be one of ${KINDS.join(", ")}`);
  u.date = new Date(u.date).toISOString();
  if (u.date === "Invalid Date") throw new Error(`${where}: bad date`);
  for (const k of ["repos", "shipped", "proposed", "learnings", "prs"]) {
    u[k] ??= [];
    if (!Array.isArray(u[k])) throw new Error(`${where}: ${k} must be a list`);
    u[k] = u[k].map(String);
  }
  for (const pr of u.prs) if (!/^[\w.-]+#\d+( \(open\))?$/.test(pr)) throw new Error(`${where}: pr "${pr}" must look like repo#12`);
}
updates.sort((a, b) => b.date.localeCompare(a.date));

const git = (...a) => {
  try {
    return execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
};
const sha = process.env.GITHUB_SHA ?? process.env.VERCEL_GIT_COMMIT_SHA ?? (git("rev-parse", "HEAD") || "dev");
const version = git("describe", "--tags", "--match", "status-v*", "--dirty") || sha.slice(0, 7);
const stamp = { version, sha, built: new Date().toISOString() };

const out = await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  minify: true,
  format: "iife",
  target: "es2022",
  write: false,
  define: { __SEEDS__: JSON.stringify(seeds), __UPDATES__: JSON.stringify(updates), __OWNER__: JSON.stringify(OWNER) },
});
const js = out.outputFiles[0].text.replaceAll("</script", "<\\/script");

// Colours, type and spacing from @manuel-software/tokens, inlined so the page is one file.
const tokens = readFileSync(createRequire(import.meta.url).resolve("@manuel-software/tokens/tokens.css"), "utf8").replaceAll("</style", "<\\/style");

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
cpSync("public", "dist", { recursive: true });
const html = readFileSync("index.template.html", "utf8")
  .replace("/*__TOKENS__*/", () => tokens)
  .replaceAll("__SITE_URL__", SITE_URL)
  .replaceAll("__VERSION__", version)
  .replaceAll("__SHA__", sha)
  .replace("/*__APP__*/", () => js);
writeFileSync("dist/index.html", html);
writeFileSync("dist/seeds.json", JSON.stringify(seeds, null, 2) + "\n");
writeFileSync("dist/version.json", JSON.stringify(stamp, null, 2) + "\n");
writeFileSync(
  "dist/manifest.webmanifest",
  JSON.stringify({ name: "Status", short_name: "Status", start_url: "./", display: "standalone", background_color: "#f4f4f1", theme_color: "#0a0a0b",
    icons: [{ src: "icon-192.png", sizes: "192x192", type: "image/png" }, { src: "icon-512.png", sizes: "512x512", type: "image/png" }] }, null, 2) + "\n",
);
// Atom feed of the updates, for feed readers and link previews of the feed itself.
const x = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const li = (h, xs) => (xs.length ? `<h3>${h}</h3><ul>${xs.map((s) => `<li>${x(s)}</li>`).join("")}</ul>` : "");
writeFileSync(
  "dist/updates.xml",
  `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
<title>Status updates</title>
<id>${SITE_URL}/updates.xml</id>
<link rel="self" href="${SITE_URL}/updates.xml"/>
<link href="${SITE_URL}/#updates"/>
<updated>${updates[0]?.date ?? stamp.built}</updated>
<author><name>Manuel Sousa</name></author>
${updates
  .map(
    (u) => `<entry>
<title>${x(u.title)}</title>
<id>${SITE_URL}/#u-${x(u.id)}</id>
<link href="${SITE_URL}/#u-${x(u.id)}"/>
<updated>${u.date}</updated>
<summary>${x(u.summary)}</summary>
<content type="html">${x(`<p>${x(u.summary)}</p>${li("Shipped", u.shipped)}${li("Next", u.proposed)}${li("Learned", u.learnings)}`)}</content>
</entry>`,
  )
  .join("\n")}
</feed>
`,
);
console.log("dist/index.html", version, html.length, "bytes;", seeds.length, "default repos;", updates.length, "updates");
