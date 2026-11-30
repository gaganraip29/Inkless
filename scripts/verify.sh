#!/usr/bin/env bash
# One-command verification for Mera Hisaab (Linux/macOS/WSL).
#   bash scripts/verify.sh            -> Node checks + Docker checks (Docker skipped if not installed)
#   SKIP_DOCKER=1 bash scripts/verify.sh
# Needs no API keys or env vars. Exits non-zero on the first failure.
set -euo pipefail
cd "$(dirname "$0")/.."
ok() { printf '  \033[32m✔\033[0m %s\n' "$1"; }
step() { printf '\n\033[1m▶ %s\033[0m\n' "$1"; }

NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]")
if [ "$NODE_MAJOR" -lt 20 ]; then echo "Node 20 or newer is required (found $(node -v)). Use Docker, or install Node 20 (see .nvmrc)."; exit 1; fi

step "1/5 Install (npm ci)"
if [ -d node_modules ]; then ok "node_modules present (delete it to force a clean install)"; else npm ci --no-audit --no-fund --loglevel=error && ok "dependencies installed"; fi

step "2/5 Type-check"
npx tsc --noEmit && ok "TypeScript clean"

step "3/5 Unit tests (30-sentence test set, numbers, dates, corrections, payday)"
npx vitest run && ok "all tests pass"

step "4/5 Production build"
npm run build >/dev/null && test -f dist/index.html && test -f dist/sw.js && test -f dist/manifest.webmanifest && ok "dist/ built"

if [ "${SKIP_DOCKER:-0}" = "1" ] || ! command -v docker >/dev/null 2>&1; then
  step "5/5 Docker: skipped (docker not available or SKIP_DOCKER=1)"
  exit 0
fi
step "5/5 Docker image: build, run, probe"
docker build -q -t mera-hisaab . >/dev/null && ok "image built"
docker rm -f mh-verify >/dev/null 2>&1 || true
docker run -d --name mh-verify -p 18089:8080 mera-hisaab >/dev/null
trap 'docker rm -f mh-verify >/dev/null 2>&1 || true' EXIT
for i in $(seq 1 50); do curl -sf localhost:18089/healthz >/dev/null && break; sleep 0.1; done
curl -sf localhost:18089/healthz | grep -q ok && ok "/healthz ok"
curl -sf localhost:18089/ | grep -q 'id="root"' && ok "/ serves the app"
curl -sf -o /dev/null localhost:18089/house/h-sharma && ok "deep links fall back to the app (SPA)"
# Content types matter: a module script served as application/octet-stream leaves the page blank
# while /healthz still answers ok.
ctype() { curl -sfI "localhost:18089/$1" | tr -d '\r' | grep -i '^content-type:' | head -1; }
need() { ctype "$1" | grep -qi "$2" || { echo "  FAIL $1 -> $(ctype "$1") (want $2)"; exit 1; }; ok "$1 -> $2"; }
need "" "text/html"
need manifest.webmanifest "application/manifest+json"
need sw.js "javascript"
JS=$(curl -sf localhost:18089/ | grep -o 'assets/index-[^"]*\.js' | head -1)
CSS=$(curl -sf localhost:18089/ | grep -o 'assets/index-[^"]*\.css' | head -1)
need "$JS" "javascript"
need "$CSS" "text/css"
curl -sf localhost:18089/sw.js | grep -q "$JS" && ok "service worker precaches $JS"
printf '\n\033[32mALL CHECKS PASSED\033[0m\n'
