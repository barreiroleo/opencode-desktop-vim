#!/usr/bin/env bash
# Runs the host-neutral vitest files in Psychoscript, the VM of the Rune plugin runtime.
#   1. bundles them with a small vitest stand-in (tools/psychoscript-suite/build-suite.mjs)
#   2. builds the runner (tools/psychoscript-suite, Cargo, psychoscript pinned to the fork's revision)
#   3. executes the bundle and checks that every test passed
# Environment: CARGO (command prefix, default "cargo"), CARGO_TARGET_DIR (default tools/psychoscript-suite/target),
# SKIP_CARGO_BUILD=1 to reuse an existing runner, PS_SLICE_MS for the runner's time limit.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
suite="$root/tools/psychoscript-suite"
bundle="$root/dist/psychoscript-suite/suite.js"
target="${CARGO_TARGET_DIR:-$suite/target}"
runner="$target/release/psychoscript-suite"

node "$suite/build-suite.mjs" "$bundle"

if [[ "${SKIP_CARGO_BUILD:-0}" != "1" ]]; then
  # CARGO may be a wrapper plus the command, so it is split on purpose.
  # shellcheck disable=SC2086
  CARGO_TARGET_DIR="$target" ${CARGO:-cargo} build --release --manifest-path "$suite/Cargo.toml"
fi

output="$("$runner" "$bundle")" || { echo "$output"; echo "Psychoscript failed to run the suite" >&2; exit 2; }
echo "$output"

# The runner prints the returned string quoted, so the summary is not at the start of a line.
summary="$(grep -m1 -oE 'pass [0-9]+/[0-9]+' <<<"$output" || true)"
[[ -n "$summary" ]] || { echo "no 'pass N/M' line in the output" >&2; exit 2; }
passed="${summary#pass }"; total="${passed#*/}"; passed="${passed%/*}"
if [[ "$passed" != "$total" ]]; then
  echo "Psychoscript: $passed of $total tests passed" >&2
  exit 1
fi
echo "Psychoscript: all $total tests passed"
