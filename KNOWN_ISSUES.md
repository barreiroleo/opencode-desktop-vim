# Known issues

Differences from Vim and limits of the Rune version. The scenarios in [e2e-rune](e2e-rune/README.md) cover everything not listed here.

## Missing

- No block caret, no mode colour on the composer's edge and no range flash for a yank (the `yankFlash` note stands in). Visual block is not painted, because the host's native selection is one contiguous range. The painted selection has no accent colour. They need host decorations that do not exist yet. The `composer.modeBorder` option is reserved and does nothing.
- `Ctrl-R {register}` does not work in the command line.
- `U` shows "Not supported". `z` commands are not supported.
- Search has no incremental highlight.
- `*`, `#` and the `n` that follows them show no search echo.
- `Ctrl-D`, `Ctrl-U`, `Ctrl-F` and `Ctrl-B` move the caret but do not scroll. `Ctrl-E` and `Ctrl-Y` do nothing.
- `:q`, `:e`, splits and folds do nothing.

## Different from Vim

- A mention pill becomes plain text when a rewriting edit such as `>>` or `~` covers its line.
- `Ctrl-J` and `Shift+Enter` are a separate undo step. `u` after `ab<C-j>cd<Esc>` leaves `ab` and a line break.
- Two `Shift+Left` after `Esc` select one character, not two, because the key that turns a native selection into a visual one is not applied as a movement (scenario 16 fails on this).
- `k` on the first line of a single-line prompt moves the caret to column 0.
- `:s` reports "Found N matches…", the engine's wording.
- The `W [1/2]` search message is not right-aligned as in Neovim.
- A few caret positions after `Vkdu`, `:g/b/d` and `Ctrl-O` at the end of a line are approximations.
- With the status bar on, it shows on every route, also with no composer on screen.
- A late edit, one that arrives after the key was answered, cannot carry an action. No engine produces one today.

## Requirements and risks

- It needs the patched Desktop, see [docs/rune-fork.md](docs/rune-fork.md). Stock Desktop never delivers plain letters or `Esc` to plugins.
- Upstream has not accepted the patch. The fork has to be rebased by hand, and OpenCode releases several times a day.
- Only the Dev tier (`--plugin-dir`) is tested. The trust prompt and the denied path of the `composer-keys` capability are not.
- Handler timeouts, exceptions and several key handlers at once are not tested.
