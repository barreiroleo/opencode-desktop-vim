# opencode-desktop-vim

Modal Vim editing in the prompt of OpenCode Desktop. Normal, insert, visual (character, line, block) modes, operators and text objects, registers, `.` repeat, macros, `:` commands and `/` `?` search, running on the Vim emulation of [`@replit/codemirror-vim-core`](https://www.npmjs.com/package/@replit/codemirror-vim-core).

It is a GUI plugin, so it only works in the Desktop app. The GUI plugin API is experimental.

## Requirements

- OpenCode Desktop 2.4.3 or newer, with the experimental GUI plugins API (`exports["./gui-experimental"]`).
- Node and npm to build it.

## Install

```bash
npm install
npm run build
```

Add the project directory to `plugins` in `~/.config/opencode/opencode.json` (or `opencode.jsonc`) and restart the OpenCode server, which reads the config at startup:

```jsonc
{ "plugins": ["/path/to/opencode-desktop-vim"] }
```

`npm run watch` rebuilds on every change and the GUI reloads the bundle.

## Options

Use the object form of a plugin entry to pass options. They may sit under a `vim` key or directly in `options`.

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
| `composer.modeIndicator` | `true` | The mode and the pending keys at the right end of the composer toolbar. |
| `composer.modeBorder` | `true` | A coloured border on the composer's left edge for the mode. |
| `statusBar` | `false` | A window-wide bar at the bottom with the mode and the pending keys. It shows only while a composer is on screen, and takes the command line and the messages instead of the bar above the composer. |

The options are independent. With all of them off, the block caret still shows the mode.
Only booleans are valid. An invalid value logs a warning and uses the default, and unknown keys are ignored.

## Turning it on and off

Run `/vim` in the prompt, or "Toggle Vim mode" in the command palette. The choice is stored globally and survives restarts. With Vim off the plugin does not touch any key.

## What it supports

- Motions, counts, operators (`d c y < > g~ gu gU`), text objects, `.` repeat, `u` and `Ctrl-R`.
- Visual, visual line and visual block (`I`, `A`, `c`, `d`, `y`, `o`, `gv`).
- Registers, marks, macros (`q`, `@`). The unnamed register mirrors the system clipboard, so `p` and `P` paste what you copied elsewhere and yanks reach other apps.
- `:` ex commands that edit text (`:s`, `:d`, `:%s`, ranges, line numbers) and `/`, `?`, `n`, `N`, `*`, `#`.
- The command line has caret editing (arrows, Home, End, Ctrl-U, Ctrl-W), history with Up, Down, Ctrl-P and Ctrl-N, and Vim's messages. They show in a bar above the composer that only appears while there is something to say, or in the status bar when that is on.
- Insert-mode chords: Ctrl-W, Ctrl-U, Ctrl-H, Ctrl-T, Ctrl-D, Ctrl-R {register}, Ctrl-O, Ctrl-J (line break).
- Ctrl-D, Ctrl-U, Ctrl-F, Ctrl-B move the caret by prompt lines.
- A mouse drag or a double click becomes a visual selection.
- Block caret, yank flash, a colour border on the composer's left edge for the mode (insert green, normal amber, visual pink, command line blue), and the mode with the pending keys (`2d`, `"a`...) at the right end of the toolbar, next to the send button.

## How it behaves inside OpenCode

- **Esc** in normal mode with nothing pending goes to the app, so it interrupts a running session. Esc in any other state only cancels the pending command or mode.
- **Enter** in normal mode submits the prompt. In insert mode it is the app's own Enter. Enter in a command line runs it.
- **j** and **k** browse the prompt history while the prompt is empty or still shows a recalled entry. With a suggestion popover open, they move its selection.
- The suggestion popover, IME composition and Alt, Meta and unrelated Ctrl chords pass through to the app untouched.
- Ctrl chords Vim uses are claimed: Ctrl-R, Ctrl-J, Ctrl-V, Ctrl-N, Ctrl-P, Ctrl-D, Ctrl-U, Ctrl-F, Ctrl-B, Ctrl-E, Ctrl-Y and the insert chords above. Ctrl-A and similar do nothing instead of selecting all.
- Edits go through the editor's native editing, so each Vim change is one native undo step and the submitted text is the editor text.
- Switching session resets the mode and any pending command.

## Differences from Vim

- `U` (line undo) and `z` commands are not available. They show "Not supported" and change nothing.
- Visual-line block append (`V` then `A`) differs from Neovim.
- Search has no incremental highlight while typing, and no highlighting of matches.
- Undo and redo use the editor's native history. The caret after them is placed by a heuristic that follows Vim in common cases, not always.
- Ctrl-O in insert mode is emulated with Esc plus re-entering insert, so the caret at the end of a line may differ in unusual cases.
- Clipboard reads go through the plugin's main process because windows cannot read the clipboard, so `p` waits a moment for the text.
- Commands about files, windows and buffers (`:w`, `:q`, `:e`, splits, folds) do nothing useful in a prompt.
- The mode text hides when the toolbar has no room for it. The border stays.

## Development

```bash
npm run build       # one bundle, dist/gui-experimental.cjs
npm run watch
npm run typecheck
npm test
```

The tests run on an in-memory editor. The contract, parity and audit suites compare the engine against headless Neovim, so they need `nvim` on the PATH and skip themselves without it. Cases the engine knowingly fails are listed in `src/engines/contract/audit-known-failures.ts` and run as expected failures.

To test in the real app you need a Desktop dev build from source, because the stable app has no debugging port. [`docs/desktop-host.md`](docs/desktop-host.md) has the setup and the facts about the host's composer.

Layout:

- `src/core`, the engine port, the guard in front of any engine, key routing, status and undo handling. No DOM.
- `src/engines/cmvim`, the adapter that runs the Vim core over the host text.
- `src/hosts`, the composer's DOM, offsets and grapheme codec.
- `src/ui`, the block caret overlay, the mode border and text, the command-line bar and the status bar.
- `src/clipboard`, clipboard access through the main process.

## License

See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for the code this project adapts and bundles.
