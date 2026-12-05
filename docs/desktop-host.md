# OpenCode Desktop host (2.4.3)

These are the Desktop 2.4.3 DOM and behaviour facts that `src/hosts` relies on. They help when a Desktop update breaks the plugin.
They were validated with a throwaway spike in a Desktop dev build of tag `v2.4.3`.

## Composer

- The editor is `[data-component="composer-editor"]`, a contenteditable div with text nodes, `<br>` and `data-mention` pills.
- The editor grows with its text. Its parent `[data-component="composer-scroll"]` scrolls it (`max-height: 180px`, `scroll-padding-block: 16px`), or `[data-slot="composer-content"]` while history is previewed. A programmatic selection does not scroll the caret into view, so the app and the plugin scroll it by hand.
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
