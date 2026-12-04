#!/usr/bin/env bash
# Compile the real MachineSight engine to WebAssembly (clang + wasi-libc, no Emscripten).
# Needs: clang (wasm32 target), wasm-ld, wasi-libc (apt: wasi-libc libclang-rt-dev-wasm32).
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
out=${1:-$root/demo/public/machinesight.wasm}
mkdir -p "$(dirname "$out")"
exports=(ms_wasm_alloc ms_wasm_free ms_wasm_run ms_wasm_summary ms_wasm_findings ms_wasm_intervals
         ms_wasm_error ms_wasm_error_line ms_wasm_version)
flags=()
for e in "${exports[@]}"; do flags+=("-Wl,--export=$e"); done
clang --target=wasm32-wasi --sysroot=/usr -std=c17 -O2 -D_POSIX_C_SOURCE=200809L \
  -Wall -Wextra -Werror -I"$root/include" \
  -mexec-model=reactor -Wl,--export=_initialize -Wl,--allow-undefined "${flags[@]}" \
  "$root/src/parse.c" "$root/src/compare.c" "$root/src/report.c" "$root/src/wasm_api.c" \
  -o "$out"
wasm-opt -Oz --enable-bulk-memory --enable-sign-ext --enable-nontrapping-float-to-int "$out" -o "$out" 2>/dev/null || true
ls -l "$out"
