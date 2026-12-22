---
name: update-opencode-fork
description: Update the patched OpenCode fork for OpenCode Vim.
---

Use @swarm-kit with `opencode-go/deepseek-v4.1-flash` for workers.

Run builds and tests in this shell scope:

```sh
export TMPDIR=/mnt/shared/tmp OUT=/mnt/shared/tmp/e2e-rune
systemd-run --user --scope -p "CPUQuota=$(( ($(nproc) - 4) * 100 ))%" -p MemoryMax=80% "$SHELL"
```

1. In `/mnt/shared/develop/opencode`, fetch `upstream` and rebase `dev` onto `upstream/dev`.
2. Rebase `feat/composer-decorations` onto `dev`.
3. From `packages/desktop`, run `OPENCODE_RUNE_BUILD_CHANNEL=stable cargo build --locked --profile release-thin -p opencode-desktop --bin opencode-desktop`. This updates the target of `~/.local/share/opencode-vim/opencode-desktop`.
4. Verify `--version` reports `(stable)` and run the plugin’s `e2e-rune/run.sh` with `BIN` pointing to that executable.
5. If checks pass, copy the binary to `~/.local/share/opencode-vim/opencode-desktop-lkg` with its matching `i18n/` directory.
