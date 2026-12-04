# MachineSight

[![Live demo](https://img.shields.io/badge/live%20demo-open-1f5fd1)](https://harry0052.github.io/machinesight/)
[![CI](https://github.com/Harry0052/machinesight/actions/workflows/ci.yml/badge.svg)](https://github.com/Harry0052/machinesight/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Release](https://img.shields.io/github/v/release/Harry0052/machinesight)](https://github.com/Harry0052/machinesight/releases)
[![Coverage](https://img.shields.io/endpoint?url=https://harry0052.github.io/machinesight/badges/coverage.json)](https://github.com/Harry0052/machinesight/actions/workflows/deploy-demo.yml)

**Live demo: https://harry0052.github.io/machinesight/** (the C engine runs in your browser as WebAssembly)

Compare a legacy machine RPM readout with an independent reference sensor and flag disagreement only where the samples are comparable.

[![MachineSight demo](docs/assets/demo.png)](https://harry0052.github.io/machinesight/)

The person using it is a maintenance technician checking whether a benchtop display agrees with a separate sensor. The report is evidence for the next inspection. It is not a statement that equipment is safe, faulty, or ready to run, and it does not operate a machine. Missing, invalid, dynamic and unsynchronized samples stay unverified.

## Features

- Portable C17 engine, no third-party code: bounded CSV parser, timeline matching with a declared clock offset and skew, steady-state qualification, interval reporting.
- Declares what it cannot check: unsupported calibration, time base or undeclared clock provenance is rejected, not guessed.
- Separate counts for invalid, missing, dynamic and unmatched samples; valid-pair coverage is reported next to every result.
- One engine, two front ends: the `machinesight` CLI and a WebAssembly build behind the browser demo (edit tolerance, uncertainty, rate limit, skew and clock offset live, or drop in your own logs).
- Real data: the demo compares the ESC32 speed controller's own RPM output with an RCbenchmark RPM probe on the same motor (MIT data, see `docs/data-sources.md`).
- Memory-safety and security work: ASan/UBSan, libFuzzer, clang-tidy, threat model, secret scan (`docs/THREAT_MODEL.md`).

## Architecture

```mermaid
flowchart LR
  M[machine.csv] --> P
  R[reference.csv] --> P
  S[sidecar.txt] --> P
  P[parse.c: bounded parsing] --> C[compare.c: match, steady state, intervals] --> RP[report.c]
  RP --> CLI[machinesight CLI]
  RP --> W[wasm_api.c: WebAssembly] --> B[demo/ browser page]
```

Details and ownership rules: `docs/ARCHITECTURE.md`.

## Quickstart

One command for the live demo locally (needs clang with wasm32 support, wasi-libc, binaryen and Node 22; on Ubuntu `apt-get install clang lld wasi-libc libclang-rt-dev-wasm32 binaryen`):

```sh
make demo      # builds WebAssembly + site, serves http://127.0.0.1:4173/
```

CLI only (CMake 3.16+, gcc or clang, a POSIX shell):

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build
ctest --test-dir build --output-on-failure
./build/machinesight demo --output out/demo
```

The built-in `demo` command reads the synthetic teaching fixture in `fixtures/demo` and writes three files in `out/demo`: `summary.txt` (also printed), `findings.csv` (one row for every machine sample and every unused reference sample) and `intervals.csv`. Diagnostics, including `report_directory=...`, go to standard error.

## Usage examples

Compare the real paired logs (ESC32 readout vs RCbenchmark probe):

```sh
python3 scripts/fetch_data.py        # optional: re-download and verify the raw logs
./build/machinesight compare \
  --machine data/real/machine.csv --reference data/real/reference.csv \
  --sidecar data/real/sidecar.txt --output out/real
```

Result (frozen in `data/real/expected_summary.txt`): `valid_pair_coverage=1073/1150` (93.3%), 14 disagreement intervals, 47 dynamic, 30 unmatched and 131 missing machine rows left unverified. Why the disagreements cluster at speed steps, and how sensitive they are to the clock offset: `docs/validation.md`.

### Expected result for the synthetic teaching fixture

The frozen demo finds every planted steady disagreement and leaves the other spans unverified:

- `valid_pair_coverage=8/13` (`valid_pair_coverage_decimal=0.6153`)
- `disagreement_intervals=3`
- interval 1 is the planted 120 RPM bias on machine lines 6–8 and reference lines 5–7
- intervals 2 and 3 are the single samples on either side of the reference gap
- the 500 RPM/s ramp, the gap at 17000 ms, the invalid row, the missing row, and the unused reference at 21000 ms stay unverified

The hand calculation is in `fixtures/demo/ORACLE.md`. A byte-for-byte copy of the report is stored next to the fixture.

### Trace one finding

`findings.csv` contains:

```text
disagree,6,5,5000,5000,5000,0,1120.000,1000.000,120.000,30.000
```

Machine line 6 of `fixtures/demo/machine.csv` is `5000,1120.000,ok`. Reference line 5 of `fixtures/demo/reference.csv` is `5000,1000.000,ok`. The absolute difference is 120 RPM. The sidecar sets a 25 RPM tolerance and a 5 RPM reference allowance, so the threshold is 30 RPM.

### Compare another pair of logs

```sh
./build/machinesight compare \
  --machine fixtures/bias/machine.csv \
  --reference fixtures/bias/reference.csv \
  --sidecar fixtures/bias/sidecar.txt \
  --output out/bias
```

`fixtures/bias` is the three-sample 1120-versus-1000 proof case and reports one interval. `fixtures/gap` removes the middle reference sample. That middle machine row becomes `unmatched_machine` and the disagreement splits into two intervals.

A rejected file names the path, the line, and the field to fix. No report directory is created.

```sh
./build/machinesight compare \
  --machine fixtures/invalid/malformed.csv \
  --reference fixtures/demo/reference.csv \
  --sidecar fixtures/demo/sidecar.txt \
  --output out/bad
```

That command exits 2 and prints `rpm is not a decimal with at most 3 fractional digits`. `fixtures/invalid/uncalibrated.txt` exits 5 because the calibration status is not one of the two supported values.

## Inputs

Both logs use the header `elapsed_ms,rpm,quality`. Time is integer elapsed milliseconds. RPM has at most three fractional digits. Quality is `ok`, `invalid`, or `missing`. The sidecar is `key=value` text and must include source ids, the sampling interval, a validated time offset, the allowed skew, tolerance, reference uncertainty, the maximum reference rate, clock-alignment provenance, calibration status, and time base.

Supported calibration statuses are `synthetic-teaching-fixture` and `reference-stated`. The only supported time base is `elapsed_ms`. Empty or `undeclared` clock provenance is rejected. The comparison rules, tie break, and bounds are specified in `docs/project-contract.md`.

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Analysis completed. Disagreements may still be present. |
| 1 | Usage error. |
| 2 | Input rejected. |
| 3 | Output error. |
| 4 | Line, row, or file limit exceeded. |
| 5 | Unsupported calibration, time base, schema, or clock provenance. |

`machinesight --help` and `machinesight --version` print to standard output and exit 0.

## Data and hardware

The demo and `data/real/` use real logs from github.com/alspitz/esc_test (MIT), pinned by commit and SHA-256 and derived by `scripts/fetch_data.py`; the only modelled quantity is the estimated clock offset, which is recorded and tested (`docs/data-sources.md`, `docs/validation.md`). The CSVs in `fixtures/` are synthetic teaching data used by the tests and are not shown in the demo (`docs/data-terms.md`).

There is no live sensor, controller, or hardware path. A physical tachometer can be used only by exporting a log that already matches this contract, with its own calibration status and clock provenance filled in by the person who measured it.

## Tests

```sh
make test        # CTest: parse, compare, cli (includes the real-data report diff)
make lint        # clang-format, clang-tidy, shellcheck
make coverage    # gcov line coverage of src/ (75.8% at v0.2.0)
make fuzz        # libFuzzer on the CSV and sidecar parsers
bash scripts/compare-compilers.sh   # gcc and clang reports are byte-identical
DEMO_PORT=4205 make e2e             # Playwright against the built demo
```

Sanitizers: `cmake -S . -B build-san -DCMAKE_BUILD_TYPE=Debug -DCMAKE_C_COMPILER=gcc -DMACHINESIGHT_SANITIZE=ON && cmake --build build-san && ctest --test-dir build-san --output-on-failure`. CI runs gcc debug, clang release and gcc ASan+UBSan, the identical-compiler check, coverage, a 60 s fuzz smoke test, secret scan and dependency audit, and the demo end-to-end test. After every deploy a smoke job runs the e2e against the live site.

## Tech stack

C17, CMake/CTest, ASan/UBSan, libFuzzer, clang-tidy/clang-format, gcov/gcovr, clang + wasi-libc for WebAssembly, Vite + TypeScript, Playwright. Choices and rejected alternatives: `docs/foundation.md`. Performance profile and fix: `docs/PERFORMANCE.md`. Dependency licenses: `THIRD_PARTY_NOTICES.md`.

## Roadmap

- Clock drift (a rate, not only an offset) in the sidecar.
- Optimal one-to-one assignment as an alternative to the greedy nearest-unused join.
- More paired real recordings with a published calibration certificate for the reference.

## Contributing

See `CONTRIBUTING.md`. Security reports go through `SECURITY.md`. Project conduct: `CODE_OF_CONDUCT.md`.

## License

MIT. See `LICENSE`. Data attribution: `docs/data-sources.md`.
