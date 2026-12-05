# opencode-desktop-vim

Vim editing for the prompt of OpenCode Desktop. It has normal, insert and visual modes (character, line and block), operators, text objects, registers, `.` repeat, macros, `:` commands and `/` `?` search. The Vim behaviour comes from [`@replit/codemirror-vim-core`](https://www.npmjs.com/package/@replit/codemirror-vim-core).

This is a GUI plugin built on the experimental plugin API, so it only works in the Desktop app. See [Status](#status).

## Requirements

- OpenCode Desktop 2.4.3 or newer.
- Node and npm to build it.

## Install

```bash
npm install
npm run build
```

Add the project directory to `plugins` in `~/.config/opencode/opencode.json` and restart the OpenCode server.

```jsonc
{ "plugins": ["/path/to/opencode-desktop-vim"] }
```

## Options

Pass options with the object form of the plugin entry.

```jsonc
{
  "plugins": [
    {
      "package": "/path/to/opencode-desktop-vim",
      "options": {
        "vim": {
          "composer": { "modeIndicator": true, "modeBorder": true },
          "statusBar": false
        }
      }
    }
  ]
}
```

| Option | Default | Meaning |
| --- | --- | --- |
| `composer.modeIndicator` | `true` | Shows the mode and the pending keys at the right end of the composer toolbar. |
| `composer.modeBorder` | `true` | Colors the left edge of the composer by mode. |
| `statusBar` | `false` | Shows a bar at the bottom of the window with the mode and the pending keys. It also takes the command line and messages from the bar above the composer. |

Values must be booleans. An invalid value logs a warning and falls back to the default.

## Toggle

Run `/vim` in the prompt, or "Toggle Vim mode" in the command palette. The choice persists across restarts. With Vim off, the plugin does not touch any key.

## Features

- Motions, counts, operators (`d c y < > g~ gu gU`), text objects, `.` repeat, `u` and `Ctrl-R`.
- Visual, visual line and visual block modes.
- Registers, marks and macros. The unnamed register mirrors the system clipboard.
- Ex commands that edit text (`:s`, `:d`, `:%s`, ranges), plus `/`, `?`, `n`, `N`, `*` and `#`.
- A command line with caret editing, history and Vim's messages.
- Insert-mode chords: `Ctrl-W`, `Ctrl-U`, `Ctrl-H`, `Ctrl-T`, `Ctrl-D`, `Ctrl-R {register}`, `Ctrl-O` and `Ctrl-J` (line break).
- Mouse drag and double click create a visual selection.
- Block caret, yank flash, and a mode color on the composer's left edge (insert green, normal orange, visual purple, command line blue).

## Behaviour in OpenCode

- `Esc` in normal mode with nothing pending goes to the app, so it interrupts a running session. In any other state it only cancels the pending command or the mode.
- `Enter` in normal mode submits the prompt. In insert mode it is the app's own `Enter`. In a command line it runs the command.
- `j` and `k` browse the prompt history while the prompt is empty or shows a recalled entry. With a suggestion popover open, they move its selection.
- The suggestion popover, IME composition and unrelated `Alt`, `Meta` and `Ctrl` chords pass through to the app.
- Claimed `Ctrl` chords are `Ctrl-R`, `Ctrl-J`, `Ctrl-V`, `Ctrl-N`, `Ctrl-P`, `Ctrl-D`, `Ctrl-U`, `Ctrl-F`, `Ctrl-B`, `Ctrl-E`, `Ctrl-Y` and the insert chords. While the composer is focused, `Ctrl-J` overrides the app's `bottom.toggle`.
- Switching session resets the mode and any pending command.

## Known differences from Vim

**Not possible from a plugin**

- `U` has no equivalent because native undo keeps no per-line history. It shows "Not supported".
- Search has no incremental highlight because the engine does not provide one.
- `z` commands are not supported.

**Minor differences**

- `VjjAX` (visual-line append), `v}d`, `G2dd` with a count past the end, `v$A` in visual block and `d2g_`.
- `:s` with `\r` in the replacement.
- The caret after `Vkdu` and after `:g/b/d`.
- `:s` reports "Found N matches…", which is the engine's wording.

**Approximations**

- `Ctrl-O` at the end of a line.
- The caret after undo and redo is a heuristic.
- A yanked mention pastes as plain text.
- `o` followed by `Esc` without typing leaves extra blank lines.
- `Ctrl-E` and `Ctrl-Y` do nothing. `Ctrl-D`, `Ctrl-U`, `Ctrl-F` and `Ctrl-B` move the caret but do not scroll.
- IME composition text flashes briefly in normal mode before it is undone.
- On macOS, `Option` plus a character does nothing in normal mode.
- Clipboard reads go through the main process, so `p` waits briefly.
- File and window commands (`:w`, `:q`, `:e`, splits, folds) do nothing useful.
- The mode text hides when the toolbar lacks room.

## Status

The GUI plugin API is experimental. The plugin is pinned to `@opencode/plugin` 2.4.3 and relies on internal composer selectors, so a Desktop update may break it. Fixes usually land in `src/hosts/`. Proposals that would make it robust are in [docs/opencode-upstream.md](docs/opencode-upstream.md).

Untested:

- The shell mode of the composer.
- The touch layout.
- The status bar in narrow windows.
- Whether the composer focus ring sits under the mode border.
- Real Linux IME. Only emulated composition is tested.

## Development

```bash
npm run build       # bundles to dist/gui-experimental.cjs
npm run watch       # rebuilds on change
npm run typecheck
npm test
npm run e2e         # tests in the real app
```

The Neovim parity tests need `nvim` on the PATH and skip themselves without it. The real-app tests need a Desktop dev build, described in [docs/desktop-host.md](docs/desktop-host.md).

Source layout:

- `src/core` has key routing and the guard in front of the engine. It has no DOM.
- `src/engines/cmvim` adapts the Vim engine.
- `src/hosts` talks to the composer's DOM.
- `src/ui` has the caret, mode border, mode text, command-line bar and status bar.
- `src/clipboard` reads the clipboard through the main process.

## License

MIT, see [LICENSE](LICENSE). Adapted and bundled third-party code is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
