# opencode-desktop-vim

Edit prompts in OpenCode Desktop with Vim’s Normal, Insert, Replace and Visual modes. The plugin uses [`@replit/codemirror-vim-core`](https://www.npmjs.com/package/@replit/codemirror-vim-core) for motions, operators, text objects, registers, macros, search and `:` commands.

> [!IMPORTANT]
> Use the [`rune` plugin](https://github.com/barreiroleo/opencode-desktop-vim/tree/rune) with the [`dev-vim` Desktop fork](https://github.com/barreiroleo/opencode/tree/dev-vim). Upstream Desktop lacks the composer key handlers Vim needs. [Build the fork](docs/rune-fork.md#build-and-run) before installing the plugin.
>
> For Electron-based OpenCode Desktop 2.4.x, use [`master`](https://github.com/barreiroleo/opencode-desktop-vim/tree/master).

https://github.com/user-attachments/assets/c89b1c4e-2faf-4dee-befd-92642beca3fd

## Install

With Node.js and npm installed, build the plugin from the default branch:

```bash
git clone --branch rune https://github.com/barreiroleo/opencode-desktop-vim.git
cd opencode-desktop-vim
npm install
npm run build:rune   # writes dist/rune-plugin/opencode-desktop-vim/{plugin.toml,init.js}
```

From the same directory, launch the `dev-vim` executable. Replace `/path/to/opencode` with the fork checkout. `--plugin-dir` scans the subdirectories of `dist/rune-plugin`.

```bash
/path/to/opencode/packages/desktop/target/release-thin/opencode-desktop \
  --plugin-dir "$PWD/dist/rune-plugin"
```

Click the prompt, type `abcd`, press `Esc`, then type `0Rx`. The prompt should read `xbcd`, with `REPLACE` in the toolbar and an underline beneath `b`. Press `Esc` to return to Normal mode.

## Options

Pass them as the plugin's options in `opencode.json`, either flat or under a `vim` key.

```jsonc
{ "plugin_options": { "opencode-desktop-vim": { "statusBar": true } } }
```

| Option | Default | Meaning |
| --- | --- | --- |
| `composer.modeIndicator` | `true` | Shows the mode and the pending keys at the right end of the composer toolbar, coloured by mode. |
| `composer.modeBorder` | `true` | Reserved for the mode colour on the composer's edge. It does nothing yet, see [Known differences](#known-differences-from-vim). |
| `yankFlash` | `true` | Highlights yanked text for 250 ms. |
| `statusBar` | `false` | Shows a bar at the bottom of the window with the mode and the pending keys. It also takes the command line and messages from the row above the composer. |

Values must be booleans. An invalid value logs a warning and falls back to the default.

## Toggle

Run `/vim` in the prompt, use "Toggle Vim mode" in the command palette, or the switch in Settings. The choice persists across restarts. With Vim off, the plugin consumes no key.

## Features

The [Rune scenarios](e2e-rune/README.md) exercise these features in the patched app. Check screenshots to verify caret shapes and highlights.

- Normal mode editing: `x`, `dd`, counts, `cw`, `ciw`, `dw`, `~`, `.` repeat, `u` and `Ctrl-R`, with one undo step per change and per put.
- `R` enters Replace mode. Typing overwrites text under the underline caret. Normal and Visual block modes use a block caret.
- `v` and `V` use the native character and line selections. `Ctrl-V` selects a rectangular block for deletion, insertion or appending.
- `/` and `?` highlight matches as you type. `Esc` restores the previous search. `n`, `N`, `*` and `#` highlight matches, and `:noh` hides them until the next search.
- `yy` and `p` through the system clipboard.
- Ex commands that edit text (`:s`, `:%s///g`, `:d`, ranges).
- A command line above the composer with the caret, history, `Esc` to cancel and Vim's messages, including `E486: Pattern not found`, the search echo with its wrap marker and count (`/foo W [1/2]`). An empty `:` followed by `Enter` does nothing.
- `Enter`, `ZZ`, `:w`, `:wq` and `:x` in normal mode submit the prompt.
- `Esc` in normal mode goes to the app, so it interrupts a running session (the first `Esc` of insert mode only leaves it).
- `k` and `j` browse the prompt history while the prompt is empty or shows a recalled entry.
- `Enter` with the `@` popover open goes to the app and accepts the suggestion.
- `x` and `dw` treat a mention pill as one unit.
- The mode and pending keys in the toolbar, and the optional status bar.

Unit tests also cover registers, marks, macros, text objects and Insert mode shortcuts (`Ctrl-W`, `Ctrl-U`, `Ctrl-H`, `Ctrl-T`, `Ctrl-D`, `Ctrl-O` and `Ctrl-J` for a line break).

## Known differences from Vim

**Not there yet**

- The composer border and native selections keep their standard colours.
- Search highlights stop at 500 matches and disappear in Insert mode, after `:s` or after `:set hlsearch`. An invalid pattern keeps the last valid highlights.
- After a focus change or mouse click, search highlights and Visual blocks may stay in place until the next keystroke.
- `Ctrl-R {register}` is not available in the command line.
- In Visual block mode, `Ctrl-A` and `Ctrl-X` change only the number on the cursor line and keep the selection. `Ctrl-A` in Visual line mode and `g Ctrl-A` in Visual block mode do nothing.

**Different from Vim**

- A pill turns into plain text when a rewriting edit such as `>>` replaces the whole line.
- `Ctrl-J` and `Shift+Enter` insert a line break as a separate undo step, so `u` after `ab<C-j>cd<Esc>` leaves `ab` and a line break, where Vim undoes the whole insert.
- After `Esc`, `Shift+Left` starts a native selection. Release `Shift` and press `Left` or `h` to extend it in visual mode. Repeating `Shift+Left` leaves the selection unchanged.
- `k` on the first line of a single-line prompt moves the caret to column 0, where Vim keeps the column.
- `U` has no equivalent and shows "Not supported". `z` commands are not supported.
- `*` and `#` do not echo the search pattern in the message row.
- `:s` reports "Found N matches…", which is the engine's wording.
- `Ctrl-D`, `Ctrl-U`, `Ctrl-F` and `Ctrl-B` move the caret but do not scroll. `Ctrl-E` and `Ctrl-Y` do nothing.
- File and window commands (`:q`, `:e`, splits, folds) do nothing useful.
- A few caret positions after `Vkdu`, `:g/b/d` and `Ctrl-O` at the end of a line are approximations.

## Behaviour in OpenCode

- A command line takes every key while it is open, so none reaches the prompt, and `Esc` cancels it without interrupting the session.
- The suggestion popover and IME composition pass through to the app.
- Switching session resets the mode and any pending command.

## Development

```bash
npm install
npm test              # vitest, the engine and the core against Neovim where nvim is on the PATH
npm run typecheck
npm run build:rune
npm run build:engine-bundle
npm run check:psychoscript
export FORK=/path/to/opencode/packages/desktop
BIN="$FORK/target/release-thin/opencode-desktop" e2e-rune/run.sh
```

Source layout:

- `src/core` has the host-neutral key controller, which answers one key with a `KeyResult` and has no DOM, and the guard in front of the engine. The engine sits behind the ports in `src/core/ports.ts`.
- `src/engines/cmvim` adapts the Vim engine over a CM5 shim of the composer text.
- `src/host/rune` is the Rune host: the composer key handler, the result applier, slots for the mode and the command line, the toggle and the clipboard.
- `build/rune-plugin.mjs` bundles the plugin. The Psychoscript rules the code follows are in [docs/psychoscript.md](docs/psychoscript.md).
- `src/hosts`, `src/ui` and `src/clipboard` belong to the Electron plugin on `master`. [docs/desktop-host.md](docs/desktop-host.md) and [docs/opencode-upstream.md](docs/opencode-upstream.md) describe that version.

## License

MIT, see [LICENSE](LICENSE). Adapted and bundled third-party code is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
