#!/usr/bin/env bash
# One-time setup for Hometrainer on macOS and Linux. Safe to run again.
# Usage: ./scripts/setup.sh [--yes] [--skip-build]
set -euo pipefail

MIN_NODE="22.13.0"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SKIP_BUILD=0
for arg in "$@"; do
  case "$arg" in
    -y|--yes) ;; # accepted for parity with setup.ps1; nothing to confirm here
    --skip-build) SKIP_BUILD=1 ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done

step() { printf '\n\033[36m==> %s\033[0m\n' "$1"; }
ok() { printf '    \033[32m%s\033[0m\n' "$1"; }
warn() { printf '    \033[33m%s\033[0m\n' "$1"; }
fail() { printf '\n\033[31mERROR: %s\033[0m\n' "$1" >&2; exit 1; }

# version_ge A B: true when A >= B (dotted versions)
version_ge() { [ "$(printf '%s\n%s\n' "$2" "$1" | sort -V | head -n1)" = "$2" ]; }

cd "$ROOT"
echo "Hometrainer setup"
echo "Folder: $ROOT"

step "Checking Node.js (need $MIN_NODE or newer)"
if command -v node >/dev/null 2>&1; then
  NODE_VERSION="$(node --version | sed 's/^v//')"
  if version_ge "$NODE_VERSION" "$MIN_NODE"; then
    ok "Node.js $NODE_VERSION found."
  else
    fail "Node.js $NODE_VERSION is too old. Install the LTS from https://nodejs.org (or: brew install node / nvm install --lts), then run this again."
  fi
else
  fail "Node.js is not installed. Install the LTS from https://nodejs.org (or: brew install node / nvm install --lts), then run this again."
fi

if [ -f "$ROOT/.release" ]; then
  step "Release download detected: dependencies and build are included"
else
  step "Installing dependencies (first time takes a few minutes)"
  if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi
  ok "Dependencies installed."
  if [ "$SKIP_BUILD" -eq 0 ]; then
    step "Building Hometrainer"
    npm run build
    ok "Build finished."
  fi
fi

step "Preparing settings"
if [ ! -f .env ]; then
  cp .env.example .env
  ok "Created .env (you can leave the Strava keys empty and enter them in the browser)."
else
  ok ".env already exists, left unchanged."
fi
DATA_DIR_VALUE="$(grep -E '^[[:space:]]*DATA_DIR[[:space:]]*=' .env | tail -n1 | cut -d= -f2- | tr -d '[:space:]"'"'" || true)"
DATA_DIR_VALUE="${DATA_DIR_VALUE:-./data}"
case "$DATA_DIR_VALUE" in /*) DATA_PATH="$DATA_DIR_VALUE" ;; *) DATA_PATH="$ROOT/$DATA_DIR_VALUE" ;; esac
mkdir -p "$DATA_PATH"
ok "Data folder: $DATA_PATH"

printf '\n\033[32mSetup complete.\033[0m\n\nNext:\n  1. Run ./scripts/start.sh (or: npm start)\n  2. Open http://localhost:4100 and follow the steps to connect Strava.\n\n'
