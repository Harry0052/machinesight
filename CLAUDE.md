# MachineSight: notes for Claude Code

C17 engine (src/) + CLI + WebAssembly build + static demo (demo/). Compares a legacy RPM log with a reference tachometer log; unverifiable spans stay unverified. Not a safety tool.

## Commands

- Build + test: `make test` (CMake Release + CTest: parse, compare, cli)
- Lint: `make lint` (clang-format, clang-tidy, shellcheck)
- Coverage: `make coverage` (prints the line percentage of src/)
- Sanitizers: `cmake -S . -B build-san -DCMAKE_BUILD_TYPE=Debug -DMACHINESIGHT_SANITIZE=ON && cmake --build build-san && ctest --test-dir build-san`
- Fuzz: `make fuzz` (clang libFuzzer)
- Both compilers identical: `bash scripts/compare-compilers.sh`
- Real data: `make fetch-data` (verifies SHA-256, rewrites data/real/); `python3 scripts/fetch_data.py --check`
- Demo build: `make demo-build` (WebAssembly + Vite into demo/dist); serve: `DEMO_PORT=4205 make demo`
- E2E: `DEMO_PORT=4205 make e2e` (Playwright; `BASE_URL=... npx playwright test` in demo/ for a live site)
- Screenshot: `make screenshot` writes docs/assets/demo.png
- Third-party notices: `(cd demo && npm ci) && node scripts/third-party.mjs > THIRD_PARTY_NOTICES.md`

## Conventions

- Keep parsing, matching, steady-state and reporting separate; core has no I/O except `ms_load_*` and main.c.
- Bounded input only: respect the limits in include/machinesight/ms.h; new parsing needs tests under sanitizers.
- Data: no fake data in product or demo. `fixtures/` is synthetic and test-only; `data/real/` is derived from real logs with SHA-256 checks. Record sources in docs/data-sources.md.
- Changing a report format means updating fixtures/demo/expected_*, data/real/expected_*, fixtures/MANIFEST.md checksums.
- Never add control, shutdown or safe-to-operate behaviour.
- Conventional Commits (feat, fix, docs, test, ci, chore, perf, build). Format with clang-format (`.clang-format`).
- CI deploys demo/dist to gh-pages from main (deploy-demo.yml); release.yml runs when the owner pushes a tag `v*.*.*` and builds the release from the matching CHANGELOG.md entry.
