---
name: update-opencode-fork
description: Rebase the OpenCode Vim fork, build with browser support and run Rune tests.
---

Use @swarm-kit with `opencode-go/deepseek-v4.1-flash` workers. Run builds and tests in this scope:

```sh
export TMPDIR=/mnt/shared/tmp OUT=/mnt/shared/tmp/e2e-rune
systemd-run --user --scope -p "CPUQuota=$(( ($(nproc) - 4) * 100 ))%" -p MemoryMax=80% "$SHELL"
```

In `/mnt/shared/develop/opencode`, fetch `upstream`. Rebase `feat/composer-edits`, `feat/composer-visuals` and `feat/composer-keys` independently onto `upstream/dev`. Run all Cargo commands from `packages/desktop`.

1. Check each branch with `cargo check --locked -p opencode-desktop --features browser`.
2. Create a temporary branch from `upstream/dev`. Merge the three branches in the order listed, using `git merge --no-ff` for each.
3. Keep the `composer_write` implementation from keys and the server, route and VM checks. Merge the service methods and module declarations. Put any new behaviour in the owning PR.
4. Regenerate the contract after each merge with `cargo run --locked -p opencode-plugin-spec -- --write`. Verify that the combined API is the union of the three branches.

From `packages/desktop`, resolve the browser pins in Bash:

```bash
set -euo pipefail
export OPENCODE_BROWSER_ENGINE_SOURCE=https://opencode.ai/update/api/dev/browser-engine/opencode
pins=$(OPENCODE_CHANNEL=dev RESOLVE_OFFICE=false OPENCODE_BROWSER_ENGINE_INDEX_URL="$OPENCODE_BROWSER_ENGINE_SOURCE" \
  bash ../../.github/release/engine-feed.sh --resolve-linux-pins x64)
wrapper=$(sed -n 's/^browser_wrapper_sha256=//p' <<< "$pins")
cef=$(sed -n 's/^browser_cef_sha256=//p' <<< "$pins")
```

If the feed lacks the required revision, start a fresh Bash session in the same scope and directory and build it locally. Stop on revocation or any other error.

1. Run `bash apps/browser-engine/scripts/package-linux.sh --arch x64 --component "$part" "$out"` for `wrapper` and `cef`. Use separate output directories (`wrapper_dir` and `cef_dir`). Share `CEF_PATH` and `CARGO_TARGET_DIR` under `$TMPDIR` only for these builds.
2. Save both archives in `~/.local/share/opencode-vim/browser-<version>/`. Merge their matching indexes there with `jq -s '.[0].release.targets += .[1].release.targets | .[0]' "$wrapper_dir/index.json" "$cef_dir/index.json" > index.json`.
3. Verify each archive against its indexed SHA-256. Set `wrapper` and `cef` to the verified hashes and export `OPENCODE_BROWSER_ENGINE_SOURCE` as the absolute `file://` URL of `index.json`.

Build and verify from `packages/desktop`:

```bash
set -euo pipefail
[[ $wrapper =~ ^[0-9a-f]{64}$ && $cef =~ ^[0-9a-f]{64}$ ]] || exit 1
export OPENCODE_RUNE_BUILD_CHANNEL=stable OPENCODE_BROWSER_ENGINE_TRUST="sha256:$wrapper" OPENCODE_BROWSER_CEF_TRUST="sha256:$cef"
cargo build --locked --profile release-thin -p opencode-desktop --bin opencode-desktop --features browser
export BIN="$HOME/.local/share/opencode-vim/opencode-desktop"
"$BIN" --version | grep -F '(stable)'
for pin in "$OPENCODE_BROWSER_ENGINE_SOURCE" "$OPENCODE_BROWSER_ENGINE_TRUST" "$OPENCODE_BROWSER_CEF_TRUST"; do
  grep -aFq "$pin" "$BIN"
done
```

From the plugin root, run `npm run build:rune && e2e-rune/run.sh`. If all scenarios pass, move `dev-vim` to the tested commit and verify the last-known-good copy with `cp "$BIN" "$BIN-lkg" && cmp "$BIN" "$BIN-lkg"`.
After verification, remove stale artifacts. Keep the executables, browser files and reusable Cargo caches.

Report the browser source, revision and test results. Push only on request. Verify each remote tip and use explicit `--force-with-lease` values for rewritten branches.
