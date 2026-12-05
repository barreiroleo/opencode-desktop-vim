# OpenCode Desktop host (2.4.3)

Facts validated with a throwaway spike in a Desktop dev build of tag `v2.4.3`.

## Loading the plugin

Add the project directory to `plugins` in the global `~/.config/opencode/opencode.json(c)`:

```jsonc
{ "plugins": ["/path/to/opencode-desktop-vim"] }
```

Desktop reads `exports["./gui-experimental"]` (a single CommonJS bundle) and assigns the plugin id from the package name.
The server reads the config at startup. After that, `npm run watch` reloads the GUI on each rebuild.

## Testing in a real app

Stable Desktop never opens a remote debugging port (`packages/desktop/src/main/lifecycle/configure.ts`).
`npm run e2e` drives a dev build from source, with Playwright over CDP.

```bash
git clone --branch v2.4.3 --depth 1 https://github.com/anomalyco/opencode.git ~/opencode-2.4.3
(cd ~/opencode-2.4.3 && bun install)
OPENCODE_SRC=~/opencode-2.4.3 npm run e2e
```

The run takes about 2.5 minutes and needs ports 5173 and 9333 free (`OPENCODE_E2E_CDP_PORT` changes the second).
It fails at once, with the steps above, when `OPENCODE_SRC` is missing.

- **The plugin is built in a copy.** The setup copies the tracked files to a temp directory, runs `npm ci` and `npm run build` there, and loads that copy. `dist/` is never rewritten, so a Desktop that loads it keeps working.
- **The app is isolated.** `bun dev` starts in its own process group with `OPENCODE_DESKTOP_TEST_ROOT` (user data, database, config, cache and state under a temp directory) and `OPENCODE_CONFIG_DIR` holding the plugin entry in the object form. The user's sessions and settings are not touched.
- **Cleanup is by process group and by marker.** The group does not reach the server child (`serve --service`), which starts in its own session, so every process also carries an `OPENCODE_E2E_ROOT` variable. Teardown stops the group and the marked processes, never anything by name or port, and removes the temp directory. This needs `/proc`, so it runs on Linux.
- **Files share an app.** `e2e/tests/*.test.ts` run in one process, one at a time. The app restarts only when the plugin options change, so `*.options.test.ts` files run last.
- **Some tests call a model.** `modes-esc`, `history-popover` and `toggle-session` send prompts to the dev build's default model (Big Pickle, which needs no key), and the Esc tests interrupt long answers.
- **The clipboard is the machine's.** The unnamed register mirrors the system clipboard, so the clipboard tests overwrite it.

Screenshots of failures, a few named ones, and the app logs go to `e2e/artifacts/` (ignored by git).

`e2e/support/` has the launcher (`app.ts`), process control (`processes.ts`), the plugin build and the page helpers (`page.ts`).
A test file starts with `const page = composer(options)`, which gives each test an empty composer in insert mode.

GUI plugins do not load in the web UI. Bundles reach the windows only through Electron IPC.

## Composer

- The editor is `[data-component="composer-editor"]`, a contenteditable div with text nodes, `<br>` and `data-mention` pills.
- A capture-phase `keydown` listener on `window` runs before the app keymap. `preventDefault` plus `stopImmediatePropagation` hides the key from it.
- Escape is bound to `prompt.stop`. It interrupts a running session, unless a popover is open.
- Synthetic `KeyboardEvent("keydown")` on the editor works. Enter submits, and ArrowUp on an empty prompt recalls history.
- Shift+Enter inserts a line break with `document.execCommand("insertLineBreak")`, so `HostEditor.lineBreak()` does the same for Ctrl-J.
- Ctrl+J is bound to `bottom.toggle` (`mod+j`), and Ctrl+V pastes natively. The engine consumes both in the capture phase, so the app never sees them.
- The suggestion popover is open while `[data-component="composer-suggestions"]` exists. The editor has no aria state in 2.4.3.
- The history popover adds `[data-history-preview]` and moves focus to `input[role="combobox"][aria-label="Prompt history"]`.
- `ComposerPill` renders only inside a session, and the host has no slot near the composer. Only 12px of the window show below the composer.
- The toolbar row is `[data-slot="composer-controls"]` (a scrolling row of the agent, model and variant controls) followed by `[data-slot="composer-actions"]` (send).
- The variant control is `opacity: 0` until the composer is hovered or the control is focused, but keeps its box. Any overlay in the toolbar has to skip invisible controls and react to hover.
- The mode text and stripe and the command-line bar are fixed elements measured from the composer, so they work on the new-session screen too, which has the same composer. The stripe is an inset shadow over the composer rect with its border radius.
- The status bar is an element handed to the `window.bottom` slot, a window-wide strip after the main content (24px here). It hides itself while no composer is on screen, since the slot renders on every screen, Home included. App toasts are fixed above it and do not overlap it.

## Clipboard

Windows may write to the clipboard but not read it (`packages/desktop/src/main/windows/security.ts`).
Reading has to go through the plugin's main process.
