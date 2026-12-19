# opencode-desktop-vim

> [!NOTE]
> This plugin for the Electron-based OpenCode Desktop is being rewritten as a Psychoscript plugin for the new OpenCode Desktop plugin runtime, Rune. The rewrite lives on the `rune` branch. `master` keeps the Electron version and remains the default branch.

Vim editing for the prompt of OpenCode Desktop. It has normal, insert and visual modes (character, line and block), operators, text objects, registers, `.` repeat, macros, `:` commands and `/` `?` search. The Vim behaviour comes from [`@replit/codemirror-vim-core`](https://www.npmjs.com/package/@replit/codemirror-vim-core).

https://github.com/user-attachments/assets/a3cb853a-c1fe-4b28-8133-9b8164079d6f

This is a GUI plugin built on the experimental plugin API, so it only works in the Desktop app. See [Status](#status).

## Requirements

OpenCode Desktop 2.4.3 or newer.

## Install

```bash
opencode plugin add github:barreiroleo/opencode-desktop-vim#release
```

The `release` branch holds the built plugin. Following it updates the plugin with each change to `master`.

Desktop loads GUI plugins from the global config, so the entry must be in `~/.config/opencode/opencode.json`.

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
- `ZZ`, `:w`, `:wq` and `:x` submit the prompt, like `Enter` in normal mode.
- `Enter` in normal mode submits the prompt. In insert mode it is the app's own `Enter`. In a command line it runs the command.
- The command line and the messages show above the composer only while there is something to say. With `statusBar` on, they show in the bar at the bottom of the window. While a command line is open it takes every key, so none reaches the prompt, and `Esc` cancels it without interrupting the session.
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
- `Ctrl-R {register}` is not available in the command line.
- File and window commands (`:w`, `:q`, `:e`, splits, folds) do nothing useful.
- The mode text hides when the toolbar lacks room.

## Status

The GUI plugin API is experimental. The plugin builds against `@opencode/plugin` `^2.4.3`, and CI checks the latest SDK daily. The e2e suite runs against the Desktop 2.4.3 source. The plugin relies on internal composer selectors, so a Desktop update may break it. Fixes usually land in `src/hosts/`. Proposals that would make it robust are in [docs/opencode-upstream.md](docs/opencode-upstream.md).

Untested:

- The shell mode of the composer.
- The touch layout.
- The status bar in narrow windows.
- Whether the composer focus ring sits under the mode border.
- Real Linux IME. Only emulated composition is tested.

## Development

To run a local checkout, build it and add its directory to `plugins` in `~/.config/opencode/opencode.json`. Building needs Node and npm.

```jsonc
{ "plugins": ["/path/to/opencode-desktop-vim"] }
```

The server reads the config at startup. After that, `npm run watch` reloads the GUI on each rebuild.

```bash
npm install
npm run build       # bundles to dist/gui-experimental.cjs
npm run watch       # rebuilds on change
npm run typecheck
npm test
npm run e2e         # tests in the real app
npm run build:engine-bundle      # engine and core for Psychoscript, in dist/engine-bundle.cjs
npm run check:psychoscript       # scans for constructs Psychoscript rejects
scripts/run-psychoscript-suite.sh # runs the host-neutral tests in Psychoscript (needs cargo)
```

The Neovim parity tests need `nvim` on the PATH and skip themselves without it. The real-app tests need a Desktop dev build, described in [e2e/README.md](e2e/README.md). Stable Desktop opens no debugging port, so automated tests cannot use it.

The `release` branch is built by CI. OpenCode installs git plugins without running scripts and fails if `package.json` has a `build` or `prepare` script, so the workflow in `.github/workflows/release.yml` tests and builds `master`, then commits the bundle with a reduced `package.json` to `release`. Do not edit that branch by hand.

The workflow in `.github/workflows/compat.yml` runs daily and on each push to `master`. It typechecks, tests and builds against the minimum and the latest `@opencode/plugin`, so it catches SDK API changes but not Desktop DOM changes.

Source layout:

- `src/core` has key routing, the guard in front of the engine and the host-neutral `KeyController`, which answers one key with a `KeyResult` (`src/core/key-result.ts`) and has no DOM. The engine sits behind the ports in `src/core/ports.ts`, so it can be swapped.
- `src/engines/cmvim` adapts the Vim engine. It runs it over a CM5 shim of the composer text. Corrections use the public Vim API (`defineOperator`, `defineMotion`). The Electron build uses the library as shipped. The Psychoscript bundle patches `vim.js` at build time, see [docs/psychoscript.md](docs/psychoscript.md).
- `src/hosts` talks to the composer's DOM, including `VimController`, the Electron key controller. Each grapheme and each mention pill is one text unit. Edits go through `execCommand` to keep native undo and the app's input parsing.
- `src/ui` has the caret, mode border, mode text, command-line bar and status bar.
- `src/clipboard` reads the clipboard through the main process, because windows cannot read it.

Design decisions:

- Behaviour in OpenCode follows [opencode-vim](https://github.com/Tarquinen/opencode-vim).
- The engine is `@replit/codemirror-vim-core`. It replaced `@vimee/core` because it matched Neovim in 112 of 122 audit cases, against 75 for vimee.
- Undo belongs to the composer's native history. A change and its typed text form one undo step.

Open items:

- OpenCode 2.4.3 bugs, which also happen with the plugin off. Recalling past the latest history entry corrupts the text, and the first prompt of a session is not saved to history.

## License

MIT, see [LICENSE](LICENSE). Adapted and bundled third-party code is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
