// Serves the built demo and the tokens' demo.css for Playwright.
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const pkg = join(dirname(fileURLToPath(import.meta.url)), "..");
const tokens = join(pkg, "..", "tokens", "dist");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const port = Number(process.argv[2] ?? 8034);

createServer((req, res) => {
  const { pathname } = new URL(req.url ?? "/", "http://localhost");
  const path = pathname === "/" ? "/demo/index.html" : pathname;
  const root = path.startsWith("/tokens/") ? tokens : pkg;
  const file = join(root, normalize(path.startsWith("/tokens/") ? path.slice(8) : path));

  if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) {
    res.statusCode = 404;
    res.end();
    return;
  }

  res.setHeader("content-type", types[extname(file)] ?? "application/octet-stream");
  createReadStream(file).pipe(res);
}).listen(port);
