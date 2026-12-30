#!/bin/sh
# Pack every package and install it in a fresh project with npm, pnpm or bun.
set -eu
tool="$1"
root="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d)"
for dir in "$root"/packages/*/; do
  (cd "$dir" && npm pack --silent --ignore-scripts --pack-destination "$work" >/dev/null)
done
cd "$work"
echo '{"name":"consumer","private":true,"type":"module"}' > package.json
case "$tool" in
  npm) npm install ./*.tgz ;;
  pnpm) pnpm add ./*.tgz ;;
  bun) bun add ./*.tgz ;;
esac
node -e 'import("@manuel-software/tokens").then((t) => { if (t.color.light.accent !== "#1d3fd8") process.exit(1); console.log("ok", process.argv[1]); })' "$tool"
test -f node_modules/@manuel-software/tokens/dist/tokens.css
test -f node_modules/@manuel-software/tokens/logos/wordmark-light.svg
node -e 'import("@manuel-software/capture").then((c) => { if (typeof c.capture !== "function" || c.cameraSupport().live) process.exit(1); console.log("ok capture"); })'
test -f node_modules/@manuel-software/capture/dist/index.d.ts
node -e 'import("@manuel-software/core").then((c) => { if (c.check({ u: "a.b" }, { u: c.username() }).u === undefined) process.exit(1); console.log("ok core", process.argv[1]); })' "$tool"
test -f node_modules/@manuel-software/core/dist/core.css
node -e 'Promise.all([import("@manuel-software/widget-layouts"), import("@manuel-software/widget-layouts/server")]).then(([w, s]) => { const l = w.compact([{ i: "a", x: 0, y: 4, w: 2, h: 2 }], 12); if (l[0].y !== 0 || typeof s.createBoardHandler !== "function") process.exit(1); console.log("ok widget-layouts", process.argv[1]); })' "$tool"
node -e 'import("@manuel-software/widget-layouts-react").then((r) => { if (typeof r.useBoardLayout !== "function") process.exit(1); console.log("ok widget-layouts-react", process.argv[1]); })' "$tool"
