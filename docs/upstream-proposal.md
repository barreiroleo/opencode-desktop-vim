# Draft: comment for anomalyco/opencode

> DRAFT. Not posted. Review before sending anything. The text below is the comment.

---

## A minimal host API for modal editing in the Rune composer

Modal editors (Vim, Helix-style) cannot be built on the composer API of contract 1.22. A plugin sees the composer's text and selection, but not the keys. Plain letters and `Esc` go to the text field or to `prompt.stop` and never reach a plugin. Contract 1.22 added the composer's `Selection`, `SetSelection` and `RevealCaret`, which is the output side. The input side is missing.

I wrote a Vim plugin for the composer and the smallest patch that lets it work. I would like to know if this shape is acceptable before opening a PR.

### The API

```ts
// capability "composer-keys"
ctx.AddComposerKeyHandler({ id, order?, onKey(e: ComposerKeyEvent): ComposerKeyResult | boolean | void })

ComposerKeyResult { consume, ops?: ComposerEditOp[], selection?, reveal?, action? }
ComposerEditOp    { kind: "replace" | "undo" | "redo", start?, stop?, text? }

Composer.Pills(), Composer.UndoDepth(), Composer.ReplaceRanges(ops, selection?)
```

- The handler is synchronous and runs first in `composer_on_key_inner`. `true` or `consume: true` takes the key. A throw, a Promise or anything else passes it on untouched.
- The result is declarative. The host applies the edits, the selection and `reveal` in the same key event, as one undo group, and then an optional `action` (`submit`, `historyPrev`, `newline`...). So a plugin never races the host's own handling and needs no event-loop round trip per key.
- `Pills` and `UndoDepth` let a plugin treat a mention as one unit and undo as the composer does. `ReplaceRanges` applies the same edits for work that finishes later, such as a put that waits for the clipboard.
- The toolbar fix is separate. A `composer.toolbar` slot that changed was not redrawn, because the host cached the region. It is 4 files, +16 −3.

### Precedent

The Rust CLI already works this way. `packages/cli-rs/crates/plugin-abi/src/interact.rs:16` defines `Handled::{Consume, Pass}`, and `:215` has `LayerScope::Composer`, a layer that holds while the composer has the focus (applied at `crates/plugin/src/interact.rs:423` and `:546`). `ComposerKeyHandler` is the same idea for the desktop composer.

### Size and trust

The patch is 8 commits, 34 files, +889 −101, of which 20 files and +382 −8 are not generated from `contract.json`. The capability `composer-keys` is default-deny for user and package plugins, so the trust prompt lists it. A handler that reads every key is a keylogger for the prompt, so I made it high-impact in the prompt's wording.

### Evidence

- 42 of 43 end-to-end scenarios pass in the headless desktop with the real plugin: operators, counts, text objects, `.` repeat, one-step undo, put through the clipboard, visual mode, ex edits, search, a command line, prompt history, mention pills and the `@` popover. The failing one is a plugin bug with native Shift+Arrow selections.
- No panics or plugin errors in any run.
- Cost per key, wall time from the script runner, including the engine and rendering: about 1.7 ms on a 50-line prompt and 2.7 ms on a 1000-line one. The handler's own time is about 1 ms, the limit of the clock plugins can read.

Not measured: a real window and keyboard, IME, key auto-repeat, macOS and Windows, a slow or throwing handler under load, and several plugins with handlers at once. No Rust tests accompany the patch yet.

### What you may prefer instead

- A per-key `consume` without edits, leaving the plugin to call `SetText` and `SetSelection`. That works only with a deferred apply and loses the single undo group, which is the part that made `u` behave.
- Binding keys by name, like the CLI's `Bind`, instead of one handler. A modal editor needs every key, including plain letters in a mode, so I think a catch-all is needed, but a layer with a binding list could carry it.
- Fewer `action`s, or none, if you would rather expose `ctx.commands.run` with stable command ids.
- A different name or capability.

I can open a PR from the branch `feat/composer-key-handler`, split into the contract, the host and the toolbar fix, and adapt it to whatever shape you prefer.
