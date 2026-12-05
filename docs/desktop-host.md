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
Automated tests run against a dev build from source with an isolated server:

```bash
cd opencode/packages/desktop
OPENCODE_CONFIG_DIR=<tmp>/cfg OPENCODE_DESKTOP_USER_DATA=<tmp>/userdata OPENCODE_DESKTOP_REMOTE_DEBUGGING_PORT=9333 bun dev
```

`<tmp>/cfg/opencode.jsonc` holds `{ "plugins": ["/path/to/opencode-desktop-vim"] }`, so the user's own config is left alone.
The dev build serves its renderer on port 5173, which has to be free together with 9333.

Then connect with `playwright-core` `chromium.connectOverCDP("http://127.0.0.1:9333")`.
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
