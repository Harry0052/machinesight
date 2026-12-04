# Threat model

Scope: the CLI and the WebAssembly module read two CSV logs and a sidecar from untrusted files and write three report files (CLI) or return text (browser). There is no network access, no process spawning and no persistent state.

Assets: integrity of the report (a wrong "agree" could hide a disagreement), availability of the tool, and the user's file system.

| STRIDE | Threat | Mitigation | Evidence |
| --- | --- | --- | --- |
| Spoofing | A log claims a calibration or clock source it does not have | Sidecar must name sources, calibration status and clock provenance; unsupported or empty values are rejected (exit 5); the report repeats them | `tests/test_parse.c`, `tests/test_cli.sh` |
| Tampering | Malformed or hostile CSV alters parsing (embedded NUL, overlong line, duplicate/decreasing timestamps, integer overflow) | Bounded line (511) and field (63) lengths, row (10,000) and file (8 MiB) caps, checked integer parsing, strictly increasing time, NUL rejected | `tests/test_parse.c`; libFuzzer targets `fuzz_csv`, `fuzz_sidecar` (3.0 M runs clean, `docs/validation.md`) |
| Tampering | Report path abuse: writing outside the output directory | Output names are fixed (`summary.txt`, `findings.csv`, `intervals.csv`) inside the requested directory | `tests/test_cli.sh` |
| Repudiation | Report cannot be traced to its inputs | Every finding carries machine and reference line numbers and timestamps; the summary records tolerances, offset and provenance | `fixtures/demo/ORACLE.md` |
| Information disclosure | Logs leak into reports or third parties | No network code; the browser demo loads nothing from other origins (e2e test) and user-chosen files never leave the page | `demo/e2e/demo.spec.ts` |
| Denial of service | Huge input, pathological timestamps | Hard size and row caps; matching is linear in the two row counts; 10,000 rows takes about 20 ms (`docs/PERFORMANCE.md`) | `tests/test_compare.c` |
| Denial of service | Memory growth on untrusted input | Allocation sizes derive only from bounded counts (<= 10,000 rows); ownership is documented in `docs/ARCHITECTURE.md`; ASan/UBSan + valgrind-clean runs in CI | CI jobs `gcc-sanitize`, `libfuzzer-smoke` |
| Elevation of privilege | Report text read as an operating instruction | Output says it is not an equipment condition, safe-to-operate decision or shutdown instruction; no control path exists | `README.md`, summary `limitation=` line |
| Supply chain | Malicious dependency or leaked secret | C engine has no third-party code; demo dev dependencies pinned by lockfile; CI runs `npm audit` and `gitleaks`; Actions are pinned to commit SHAs; Dependabot enabled | `.github/workflows/ci.yml`, `.github/dependabot.yml` |

Residual risk: the matcher is a deterministic greedy nearest-unused join, not an optimal assignment; clock alignment is only as good as the declared offset (`docs/validation.md`). Not in scope: attacks on the user's browser or OS, and physical tampering with instruments.
