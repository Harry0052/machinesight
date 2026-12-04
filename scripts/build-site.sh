#!/usr/bin/env bash
# Build the live demo into demo/dist: WebAssembly engine + real-data logs + Vite site + version.json.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
bash "$root/scripts/build-wasm.sh"
cd "$root/demo"
npm ci --no-audit --no-fund
npm run build
