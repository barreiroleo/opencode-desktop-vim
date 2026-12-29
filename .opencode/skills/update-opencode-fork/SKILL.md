---
name: update-opencode-fork
description: Rebase the patched OpenCode fork for OpenCode Vim, build the desktop app with browser support, and run the plugin’s end-to-end tests.
---

Use @swarm-kit with `opencode-go/deepseek-v4.1-flash` for workers.

Run builds and tests in this shell scope:

```sh
export TMPDIR=/mnt/shared/tmp OUT=/mnt/shared/tmp/e2e-rune
systemd-run --user --scope -p "CPUQuota=$(( ($(nproc) - 4) * 100 ))%" -p MemoryMax=80% "$SHELL"
```

1. In `/mnt/shared/develop/opencode`, fetch `upstream` and rebase `dev` onto `upstream/dev`.
2. Rebase `feat/composer-decorations` onto `dev`.
3. From `packages/desktop`, build the app and verify that the executable contains the `dev` browser feed URL and both checksums:

   ```bash
   set -euo pipefail
   export OPENCODE_BROWSER_ENGINE_SOURCE=https://opencode.ai/update/api/dev/browser-engine/opencode
   pins=$(OPENCODE_CHANNEL=dev RESOLVE_OFFICE=false \
     OPENCODE_BROWSER_ENGINE_INDEX_URL="$OPENCODE_BROWSER_ENGINE_SOURCE" \
     bash ../../.github/release/engine-feed.sh --resolve-linux-pins x64)
   wrapper=$(sed -n 's/^browser_wrapper_sha256=//p' <<< "$pins")
   cef=$(sed -n 's/^browser_cef_sha256=//p' <<< "$pins")
   [[ $wrapper =~ ^[0-9a-f]{64}$ && $cef =~ ^[0-9a-f]{64}$ ]] || exit 1

   export OPENCODE_RUNE_BUILD_CHANNEL=stable
   export OPENCODE_BROWSER_ENGINE_TRUST="sha256:$wrapper"
   export OPENCODE_BROWSER_CEF_TRUST="sha256:$cef"
   cargo build --locked --profile release-thin -p opencode-desktop \
     --bin opencode-desktop --features browser

   BIN="$HOME/.local/share/opencode-vim/opencode-desktop"
   "$BIN" --version | grep -F '(stable)'
   grep -aFq "$OPENCODE_BROWSER_ENGINE_TRUST" "$BIN"
   grep -aFq "$OPENCODE_BROWSER_CEF_TRUST" "$BIN"
   grep -aFq "$OPENCODE_BROWSER_ENGINE_SOURCE" "$BIN"
   ```

4. Once the build checks pass, run `BIN="$HOME/.local/share/opencode-vim/opencode-desktop" e2e-rune/run.sh` from the plugin root.
5. If every scenario passes, copy the tested executable to `~/.local/share/opencode-vim/opencode-desktop-lkg` and verify the copy with `cmp`.
6. After verifying the last-known-good copy, remove unused build artifacts. Keep the active executable and only the cache files Cargo can reuse for future builds.
7. Report the browser feed and test results. Push only on request. Use `--force-with-lease` for the rebased feature branch after checking the remote tip.
