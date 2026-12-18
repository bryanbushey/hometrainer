#!/usr/bin/env bash
# Start Hometrainer and open it in the browser. Ctrl+C stops it.
# Usage: ./scripts/start.sh [--no-browser]
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
NO_BROWSER=0
[ "${1:-}" = "--no-browser" ] && NO_BROWSER=1

if [ -z "${PORT:-}" ] && [ -f .env ]; then
  PORT="$(grep -E '^[[:space:]]*PORT[[:space:]]*=' .env | tail -n1 | cut -d= -f2- | tr -d '[:space:]"'"'" || true)"
fi
PORT="${PORT:-4100}"
URL="http://localhost:$PORT"

open_browser() {
  [ "$NO_BROWSER" -eq 1 ] && return 0
  if command -v open >/dev/null 2>&1 && [ "$(uname)" = "Darwin" ]; then open "$URL"
  elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$URL" >/dev/null 2>&1 || true
  else echo "Open $URL in your browser."; fi
}
healthy() { curl -fsS --max-time 2 "$URL/api/health" >/dev/null 2>&1; }

if healthy; then echo "Hometrainer is already running at $URL"; open_browser; exit 0; fi
if (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; then
  echo "Port $PORT is already used by another program. Stop it or set PORT=4101 in .env." >&2
  exit 1
fi
command -v node >/dev/null 2>&1 || { echo "Node.js not found. Run ./scripts/setup.sh first." >&2; exit 1; }
[ -d node_modules/tsx ] || { echo "Not installed yet. Run ./scripts/setup.sh first." >&2; exit 1; }
[ ! -f web/package.json ] || [ -f web/dist/index.html ] || { echo "Dashboard not built yet, building..."; npm run build; }

export NODE_ENV=production PORT
echo "Starting Hometrainer on $URL (Ctrl+C to stop)"
node --import tsx server/src/main.ts &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true' INT TERM
for _ in $(seq 1 120); do
  if healthy; then echo "Hometrainer is running at $URL"; open_browser; break; fi
  kill -0 "$SERVER_PID" 2>/dev/null || break
  sleep 0.5
done
wait "$SERVER_PID"
