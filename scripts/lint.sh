#!/usr/bin/env bash
# Formatting (clang-format), static analysis (clang-tidy), shell scripts (shellcheck).
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"
"${CLANG_FORMAT:-clang-format}" --dry-run -Werror src/*.c tests/*.c include/machinesight/ms.h
tidy=$("${CLANG_TIDY:-clang-tidy}" --quiet src/*.c tests/*.c -- -std=c17 -D_POSIX_C_SOURCE=200809L -Iinclude 2>&1 || true)
if grep -qE "(warning|error):" <<<"$tidy"; then
    grep -E "(warning|error):" <<<"$tidy" >&2
    echo "clang-tidy reported findings" >&2
    exit 1
fi
shellcheck scripts/*.sh tests/test_cli.sh
echo "lint ok"
