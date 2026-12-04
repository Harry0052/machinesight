# Changelog

## 0.2.0 - 2026-12-04

- Live demo: the C engine compiled to WebAssembly runs in the browser on real, paired RPM logs (ESC32 readout against an RCbenchmark RPM probe, MIT data from alspitz/esc_test), with editable rules, a chart, interval table and "bring your own logs".
- `data/real/` and `scripts/fetch_data.py`: SHA-256 verified fetch and a reproducible 100 ms derivation with an estimated, recorded clock offset.
- Performance: report rendering no longer calls printf per field; 10,000-row `compare` is 58% faster with identical output (`docs/PERFORMANCE.md`).
- Verification: libFuzzer targets for the CSV and sidecar parsers, gcov coverage build, clang-tidy and clang-format lint, secret scan and npm audit in CI.
- CI/CD: deploy-demo (gh-pages plus live smoke test) and release workflows, Dependabot, issue and PR templates.
- Docs: foundation, data sources, validation on real data, threat model, architecture. Build log moved to `docs/history/`.

