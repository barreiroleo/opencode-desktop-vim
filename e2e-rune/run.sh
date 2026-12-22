#!/usr/bin/env bash
# Runs every scenario (or the names given as arguments) in the headless desktop and checks the prompt.
#   BIN   the opencode-desktop binary built from the fork (contract 1.23). Default: the dev-fast build of the S3 tests.
#   FORK  the fork's packages/desktop folder, for the fixture.
#   OUT   where the logs, trees and screenshots go. Default /tmp/opencode/e2e-rune.
# Build the plugin first: npm run build:rune
set -uo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(dirname "$here")"
BIN="${BIN:-/mnt/shared/tmp/oc-target/dev-fast/opencode-desktop}"
FORK="${FORK:-/mnt/shared/develop/opencode/packages/desktop}"
OUT="${OUT:-/tmp/opencode/e2e-rune}"
plugins="$root/dist/rune-plugin"
mkdir -p "$OUT"
[[ -f "$plugins/opencode-desktop-vim/init.js" ]] || { echo "run 'npm run build:rune' first" >&2; exit 2; }

names=("$@")
[[ ${#names[@]} -gt 0 ]] || mapfile -t names < <(node -e 'for (const s of JSON.parse(require("fs").readFileSync(process.argv[1]))) console.log(s.name)' "$here/scenarios.json")

failed=0
for name in "${names[@]}"; do
  read -r scene at < <(node -e 'const s = JSON.parse(require("fs").readFileSync(process.argv[1])).find((x) => x.name === process.argv[2]); console.log(s.scene, s.at)' "$here/scenarios.json" "$name")
  (cd "$FORK" && timeout 120 "$BIN" --fixture apps/desktop/assets/fixture.json --scene "$scene" \
    --plugin-dir "$plugins" --script "$here/scripts/$name.json" --size 1280x820 --scale 1 --at "$at" \
    --snap "$OUT/$name.png" --tree "$OUT/$name.tree.json") >"$OUT/$name.log" 2>&1
  echo "exit=$? panics=$(grep -ci panic "$OUT/$name.log")" >"$OUT/$name.status"
  node "$here/check.mjs" "$OUT/$name.tree.json" "$name" || failed=$((failed + 1))
done
echo "$failed scenario(s) failed"
[[ $failed -eq 0 ]]
