# Foundation research

Searched 2026-12-04 (GitHub search API for star counts, last push and license; package metadata for the rest). Numbers are as returned that day.

## Decisions

| Need | Chosen | License | Evidence | Rejected and why |
| --- | --- | --- | --- | --- |
| Build and test runner | CMake + CTest (already in the repo) | BSD-3-Clause | Standard for portable C17; CTest needs nothing else | Meson/Make: no gain for a four-file library |
| Unit tests | Plain C asserts in `tests/test_*.c`, run by CTest | n/a | Zero dependencies keeps the "no third-party code" claim true and the engine buildable for WebAssembly | ThrowTheSwitch Unity (MIT, 5,481 stars, pushed 2026-10-31): healthy, but adds a vendored dependency for little over asserts. cmocka (Apache-2.0, 285 stars, last push 2023-10-12): mocking is not needed and the project is quiet |
| Memory safety | AddressSanitizer + UBSan (gcc and clang), valgrind callgrind for profiling | Compiler runtimes | Part of every CI run, see `docs/THREAT_MODEL.md` | none needed |
| Fuzzing | libFuzzer via clang (`tests/fuzz_csv.c`, `tests/fuzz_sidecar.c`) | Apache-2.0 with LLVM exceptions (llvm-project, 41,714 stars, pushed 2026-12-04) | In-tree with the compiler already required for CI | AFL++: separate toolchain |
| Static analysis | clang-tidy (`.clang-tidy`) + clang-format | LLVM | Same toolchain | cppcheck: kept out of CI to avoid duplicate findings |
| Coverage | gcov + gcovr (1,000 stars, pushed 2026-12-02) | BSD-3-Clause | Produces the line percentage for the badge | lcov: heavier output handling |
| Browser engine | The project's own C engine compiled with clang `--target=wasm32-wasi` and wasi-libc (1,048 stars, pushed 2026-12-03) | Apache-2.0 with LLVM exceptions / MIT / BSD | Available as apt packages, no SDK download | Emscripten (27,809 stars): works, but needs a 1 GB+ SDK and generates JS glue we do not need |
| Demo shell and tests | Vite + TypeScript, Playwright 1.63.0 | MIT / Apache-2.0 | Shared design kit across the portfolio | React: not needed |
| Real data | alspitz/esc_test (MIT, 1 star, last push 2021-12-27) | MIT | Only reviewed set with two independent RPM instruments and open license, see `docs/data-sources.md` | Other candidates below |

## Data candidates reviewed

| Candidate | Outcome |
| --- | --- |
| alspitz/esc_test: ESC32 own RPM log + RCbenchmark RPM probe, same motor, 2019-11-05 | Used |
| Auterion/thrust-bench-data | Rejected: repository has no license file |
| diegosdantonio/thruststand_test | Rejected: GPL-3.0 data and the "optical" channel is zero in the electrical-speed files, so no pair |
| StrawsonDesign/motor_propeller_testing, CeuAzul/polaris, miguelmiguemigu/OpenPropulsionMatch | Rejected: one RPM channel per run (the optical channel is 0 in every file checked) |
| alspitz/esc_test second pair (`Log_2019-11-07_184325` + `esc32v3_f60-1`) | Rejected: no clock offset within +-30 s brings the two series close (median absolute difference 55 RPM at best and 90th percentile 3,931 RPM) |
| boschresearch/CNC_Machining | Not examined further: no second speed instrument identified |
