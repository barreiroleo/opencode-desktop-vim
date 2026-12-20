# opencode-desktop-vim

Vim editing for the prompt of OpenCode Desktop. It has normal, insert and visual modes (character, line and block), operators, text objects, registers, `.` repeat, macros, `:` commands and `/` `?` search. The Vim behaviour comes from [`@replit/codemirror-vim-core`](https://www.npmjs.com/package/@replit/codemirror-vim-core).

https://github.com/user-attachments/assets/5e7a95f7-f753-44da-a54f-ce3326677688

The demo uses [the patched Desktop build](https://github.com/barreiroleo/opencode/tree/feat/composer-decorations) with plugin contract 1.24 for the block cursor and search highlights.

> [!WARNING]
> This branch (`rune`) is a Psychoscript plugin for the new OpenCode Desktop plugin runtime, Rune. **It needs a patched OpenCode Desktop.** Stock Desktop never hands plain letters or `Esc` to plugins, so a modal editor cannot work on it. The patch adds the `composer-keys` capability (plugin contract 1.23) and lives on the `feat/composer-key-handler` branch of a fork of `anomalyco/opencode`. See [docs/rune-fork.md](docs/rune-fork.md) for what it adds and how to build and run it, and [docs/upstream-proposal.md](docs/upstream-proposal.md) for the draft of its upstream proposal.
>
> The Electron-based plugin for OpenCode Desktop 2.4.x stays on `master`, which is the default branch.

## Requirements

- A build of the patched Desktop (contract 1.23 with `composer-keys`). Without it the plugin loads but gets no keys, and the host asks to trust a capability it does not know.
- Node and npm, to build the plugin.

Nothing is published yet. The plugin has to be built from a checkout.

## Install

```bash
npm install
npm run build:rune   # writes dist/rune-plugin/opencode-desktop-vim/{plugin.toml,init.js}
```

Start the patched Desktop with the plugin folder, which `--plugin-dir` scans for plugins:

```bash
opencode-desktop --plugin-dir /path/to/opencode-desktop-vim/dist/rune-plugin
```

The plugin declares `capabilities = ["composer-keys", "clipboard-read"]`. A development run of the Desktop grants them. Otherwise the trust prompt lists them.

## Options

Pass them as the plugin's options in `opencode.json`, either flat or under a `vim` key.

```jsonc
{ "plugin_options": { "opencode-desktop-vim": { "statusBar": true } } }
```

| Option | Default | Meaning |
| --- | --- | --- |
| `composer.modeIndicator` | `true` | Shows the mode and the pending keys at the right end of the composer toolbar, coloured by mode. |
| `composer.modeBorder` | `true` | Reserved for the mode colour on the composer's edge. It does nothing yet, see [Known differences](#known-differences-from-vim). |
| `yankFlash` | `true` | Flashes the yanked range for 250 ms on a host with contract 1.24 decorations. On an older host it shows a brief note (`6 chars yanked`, `2 lines yanked`) for 0.8 s in the message row instead. |
| `statusBar` | `false` | Shows a bar at the bottom of the window with the mode and the pending keys. It also takes the command line and messages from the row above the composer. |

Values must be booleans. An invalid value logs a warning and falls back to the default.

## Toggle

Run `/vim` in the prompt, use "Toggle Vim mode" in the command palette, or the switch in Settings. The choice persists across restarts. With Vim off, the plugin consumes no key.

## Features

The scenarios in [e2e-rune](e2e-rune/README.md) check these in the real patched app. Their expected values were confirmed with `nvim --headless --clean`.

- Normal mode editing: `x`, `dd`, counts, `cw`, `ciw`, `dw`, `~`, `.` repeat, `u` and `Ctrl-R`, with one undo step per change and per put.
- Visual mode, charwise and linewise, painted as the composer's native selection (backward too, and `V` over whole lines). Visual block (`Ctrl-V`) is painted with one range per line on a host with decorations.
- Search highlight (Vim's `hlsearch`) on a host with decorations. A submitted `/` or `?` and a real `n`, `N`, `*` or `#` highlight the matches, up to 500, and `:noh` hides them until the next search. While `/` or `?` is open the matches of what is typed show, and Esc puts the earlier search back. Hosts without decorations show no highlight. The match count and `W` stay in the message row.
- A block caret in normal mode and visual block, and a brief flash of the yanked range (`yankFlash` option). Hosts without `Composer.SetDecorations` (contract 1.23) get the native caret and a short yank note.
- `yy` and `p` through the system clipboard.
- Ex commands that edit text (`:s`, `:%s///g`, `:d`, ranges).
- Search with `/`, `?`, `n`, `N`, `*`, `#` and `:noh`.
- A command line above the composer with the caret, history, `Esc` to cancel and Vim's messages, including `E486: Pattern not found`, the search echo with its wrap marker and count (`/foo W [1/2]`). An empty `:` followed by `Enter` does nothing.
- `Enter`, `ZZ`, `:w`, `:wq` and `:x` in normal mode submit the prompt.
- `Esc` in normal mode goes to the app, so it interrupts a running session (the first `Esc` of insert mode only leaves it).
- `k` and `j` browse the prompt history while the prompt is empty or shows a recalled entry.
- `Enter` with the `@` popover open goes to the app and accepts the suggestion.
- `x` and `dw` treat a mention pill as one unit.
- The mode and pending keys in the toolbar, and the optional status bar.

Unit tests cover the rest of the engine: registers, marks, macros, text objects, block visual mode and the insert chords (`Ctrl-W`, `Ctrl-U`, `Ctrl-H`, `Ctrl-T`, `Ctrl-D`, `Ctrl-O`, `Ctrl-J` for a line break). The real app has not exercised them.

## Known differences from Vim

**Not there yet**

- No mode colour on the composer's edge. The painted selection of `v` and `V` has no accent colour, because it is the native selection. Decorations (block caret, visual block, yank and search ranges) need a host with contract 1.24. The search highlight is not drawn in insert mode, after `:s` or `:set hlsearch`, or past the first 500 matches. A pattern that is invalid while typing keeps showing the last valid one. When the composer regains focus it shows the matches of the last key, and a text changed meanwhile is corrected at the next key. A visual block painted by the plugin stays where it was until the next key if the user moves the caret with the mouse.
- `Ctrl-R {register}` is not available in the command line.

**Different from Vim**

- A pill turns into plain text when a rewriting edit such as `>>` replaces the whole line.
- `Ctrl-J` and `Shift+Enter` insert a line break as a separate undo step, so `u` after `ab<C-j>cd<Esc>` leaves `ab` and a line break, where Vim undoes the whole insert.
- `<S-Left>` and `<S-Right>` extend a native selection. The key that turns an existing native selection into a visual one is not applied as a movement, so two `Shift+Left` after `Esc` select one character, not two (scenario 16 fails on this).
- `k` on the first line of a single-line prompt moves the caret to column 0, where Vim keeps the column.
- `U` has no equivalent and shows "Not supported". `z` commands are not supported.
- Search has no incremental highlight, and `*` and `#` show no echo because the engine keeps their pattern in its own syntax.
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
e2e-rune/run.sh       # needs the patched Desktop binary, see docs/rune-fork.md
```

Source layout:

- `src/core` has the host-neutral key controller, which answers one key with a `KeyResult` and has no DOM, and the guard in front of the engine. The engine sits behind the ports in `src/core/ports.ts`.
- `src/engines/cmvim` adapts the Vim engine over a CM5 shim of the composer text.
- `src/host/rune` is the Rune host: the composer key handler, the result applier, slots for the mode and the command line, the toggle and the clipboard.
- `build/rune-plugin.mjs` bundles the plugin. The Psychoscript rules the code follows are in [docs/psychoscript.md](docs/psychoscript.md).
- `src/hosts`, `src/ui` and `src/clipboard` belong to the Electron plugin on `master`. [docs/desktop-host.md](docs/desktop-host.md) and [docs/opencode-upstream.md](docs/opencode-upstream.md) describe that version.

## License

MIT, see [LICENSE](LICENSE). Adapted and bundled third-party code is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
