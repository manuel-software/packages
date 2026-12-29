// Serves the demo for Playwright: the package (dist, demo) and the tokens' demo.css,
// plus two small JSON endpoints the demo forms post to.
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = join(dirname(fileURLToPath(import.meta.url)), "..");
const tokens = join(pkg, "..", "tokens", "dist");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const port = Number(process.argv[2] ?? 8020);
let likes = 10;

createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (req.method === "POST") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const form = new URLSearchParams(body);
      res.setHeader("content-type", "application/json");
      if (url.pathname === "/api/signup") res.end(JSON.stringify({ ok: true, email: form.get("email") }));
      else if (url.pathname === "/api/like") res.end(JSON.stringify({ ok: true, likes: ++likes }));
      else { res.statusCode = 404; res.end("{}"); }
    });
    return;
  }
  const path = url.pathname === "/" ? "/demo/index.html" : url.pathname.startsWith("/p/") || url.pathname.startsWith("/gallery") ? `/demo${url.pathname}` : url.pathname;
  const file = path.startsWith("/tokens/") ? join(tokens, normalize(path.slice(8))) : join(pkg, normalize(path));
  if (!file.startsWith(pkg) && !file.startsWith(tokens)) { res.statusCode = 403; res.end(); return; }
  if (!existsSync(file) || !statSync(file).isFile()) { res.statusCode = 404; res.end(); return; }
  res.setHeader("content-type", types[extname(file)] ?? "application/octet-stream");
  createReadStream(file).pipe(res);
}).listen(port);
