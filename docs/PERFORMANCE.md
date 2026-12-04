# Performance

Profiled 2026-12-04 on the shared 4-CPU build host, gcc 13.3 `-O2 -g` (RelWithDebInfo), valgrind 3.22 callgrind. Input: the real logs repeated back to back to the 10,000-row limit (the 8 MiB / 10,000-row cap is the largest input the program accepts), `compare` with the real sidecar.

## Profile before

Total 203,219,194 instructions. Inclusive cost by function:

| Function | Share |
| --- | --- |
| `ms_render_findings` (self + callees) | 79.4% |
| of which `buf_printf` (two `vsnprintf` calls per field) | 61.7% |
| `ms_load_csv` / `ms_parse_csv` (both files) | 12.5% |
| `ms_render_summary` | 4.8% |

Top self-cost entries are all libc printf internals (`__printf_buffer`, `_itoa_word`, `__strchrnul_avx2`): rendering the CSV report is the hotspot, not matching or parsing.

## Fix

`src/report.c`: integers and fixed-point RPM values are formatted by small bounded routines (`format_i64`, `format_rpm_fast`) instead of `vsnprintf` called twice per field. Output is byte-identical (`diff -r` of the two output directories, plus the CTest demo and real-data diffs).

## Result

| Metric (10,000 machine rows x 10,000 reference rows) | Before | After |
| --- | --- | --- |
| Instructions (callgrind `Ir`) | 203,219,194 | 85,468,174 (-58%) |
| Wall time per `compare` run, mean of 50 runs, gcc -O2 | 47.1 ms | 19.9 ms (-58%) |
| `ms_render_findings` inclusive | 161.4 M Ir | 44.1 M Ir |

Remaining cost: `ms_load_csv` 25.5 M Ir and the remaining `buf_printf` calls for text columns. Parsing is a single pass over a bounded line buffer, so no further change was made; the program already finishes in a few tens of milliseconds at the maximum input size.

Reproduce:

```sh
cmake -S . -B build-prof -G Ninja -DCMAKE_BUILD_TYPE=RelWithDebInfo && cmake --build build-prof
valgrind --tool=callgrind --callgrind-out-file=cg.out ./build-prof/machinesight compare \
  --machine big_machine.csv --reference big_reference.csv --sidecar data/real/sidecar.txt --output out/p
callgrind_annotate --inclusive=yes cg.out | head -40
```

The browser build is 211 KB of WebAssembly after `wasm-opt -Oz` and analyses the real logs in well under a frame.
