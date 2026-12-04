# Architecture

```mermaid
flowchart LR
  subgraph Inputs
    M[machine.csv]
    R[reference.csv]
    S[sidecar.txt]
  end
  subgraph core[C17 core: src/]
    P[parse.c: bounded line parser, sidecar validation]
    C[compare.c: timeline matching, steady-state qualification, intervals]
    RP[report.c: summary, findings.csv, intervals.csv]
  end
  M --> P
  R --> P
  S --> P
  P --> C --> RP
  RP --> CLI[main.c: machinesight CLI]
  RP --> W[wasm_api.c: WebAssembly exports]
  W --> B[demo/: Vite + TypeScript page]
  D[data/real, scripts/fetch_data.py] --> B
  D --> CLI
```

## Modules

- `src/parse.c` reads untrusted bytes: line, field, row and size limits, checked integers, sidecar schema. Pure functions over memory (`ms_parse_csv`, `ms_parse_sidecar`); `ms_load_*` only add file reading.
- `src/compare.c` pairs each machine sample with the nearest unused reference sample inside the skew, marks dynamic samples, flags disagreements and merges contiguous ones. No I/O.
- `src/report.c` renders the three report texts into growable buffers.
- `src/main.c` is the CLI (`demo`, `compare`) and the only place that touches the file system for output.
- `src/wasm_api.c` exposes the same functions to the browser: `ms_wasm_alloc`, `ms_wasm_run`, getters for the three report texts. Built by `scripts/build-wasm.sh` with clang and wasi-libc.
- `include/machinesight/ms.h` is the public contract and all limits.

## Ownership and memory rules

- Parsers return a heap array of samples that the caller frees; on error nothing is returned and no partial array leaks.
- `ms_compare` fills an `MsReport` whose arrays are owned by the report; `ms_report_free` releases them. On failure the report is empty.
- Rendered text is heap memory owned by the caller (`free`). In the WebAssembly module it is owned by the module until the next `ms_wasm_run`.
- No allocation depends on unchecked input: sizes are bounded by 10,000 rows and 511-character lines. There is no allocation inside the per-line parsing loop other than the row array's growth.
- Compiler targets: gcc and clang, C17, `-Wall -Wextra -Wpedantic -Werror -Wconversion`; wasm32-wasi via clang. CI runs gcc debug, clang release, gcc with ASan+UBSan, and checks gcc and clang produce byte-identical reports.

## Demo

`demo/` loads `machinesight.wasm` and the committed real logs from `data/real/`, edits the sidecar from the page's fields, calls `ms_wasm_run` and draws the result. There is no server and no third-party request.
