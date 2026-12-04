#!/usr/bin/env bash
# Build with gcov, run CTest, print the line-coverage percentage (one number) on stdout.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
dir=${COVERAGE_DIR:-$root/build-cov}
cmake -S "$root" -B "$dir" -DCMAKE_C_COMPILER=gcc -DCMAKE_BUILD_TYPE=Debug -DMACHINESIGHT_COVERAGE=ON >&2
cmake --build "$dir" >&2
ctest --test-dir "$dir" --output-on-failure >&2
gcovr -r "$root" --filter "$root/src/" --exclude "$root/src/wasm_api.c" --txt-summary "$dir" >&2
gcovr -r "$root" --filter "$root/src/" --exclude "$root/src/wasm_api.c" --json-summary-pretty "$dir" 2>/dev/null |
    python3 -c 'import json,sys; print("%.1f" % json.load(sys.stdin)["line_percent"])'
