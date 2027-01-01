# Draft: comment for anomalyco/opencode

> DRAFT. Not posted. Review before sending anything. The text below is the comment.

---

## A minimal host API for modal editing in the Rune composer

Modal editors (Vim, Helix-style) cannot be built on the composer API of contract 1.22. A plugin sees the composer's text and selection, but not the keys. Plain letters and `Esc` go to the text field or to `prompt.stop` and never reach a plugin. Contract 1.22 added the composer's `Selection`, `SetSelection` and `RevealCaret`, which is the output side. The input side is missing.

I wrote a Vim plugin for the composer and the smallest patch that lets it work. I would like to know if this shape is acceptable before opening a PR.

### The API

```ts
ctx.AddComposerKeyHandler({ id, order?, onKey(e: ComposerKeyEvent): ComposerKeyResult | boolean | void })

ComposerKeyResult { consume, action? }
ComposerEditOp    { kind: "replace" | "undo" | "redo", start?, stop?, text? }

Composer.Pills(), Composer.UndoDepth(), Composer.ReplaceRanges(ops, selection?)
Composer.SetDecorations(decor)
```

- The handler is synchronous and runs first in `composer_on_key_inner`. `true` or `consume: true` takes the key. A throw, a Promise or anything else passes it on.
- The host buffers the composer writes of each handler. It applies them in call order during the same key event if the handler consumes the key, and then runs the optional `action` (`submit`, `historyPrev`, `newline`...). Otherwise it discards them.
- Without registered handlers, keys skip plugin dispatch. IME composition and pending key sequences bypass the handlers.
- `Pills` and `UndoDepth` let a plugin treat a mention as one unit and undo as the composer does. `ReplaceRanges` applies consecutive replacements as one undo step, inside or outside a key event.

### Precedent

The Rust CLI already works this way. `packages/cli-rs/crates/plugin-abi/src/interact.rs:16` defines `Handled::{Consume, Pass}`, and `:215` has `LayerScope::Composer`, a layer that holds while the composer has the focus (applied at `crates/plugin/src/interact.rs:423` and `:546`). `ComposerKeyHandler` is the same idea for the desktop composer.

### Size and trust

The change is split into three independent branches based on `dev`. The line counts exclude files generated from `contract.json`.

| Branch | Adds | Files | Lines |
|---|---|---|---|
| `feat/composer-keys` | key handlers, write buffer and actions | 13 | +326 −13 |
| `feat/composer-edits` | range edits, pills and undo depth | 6 | +204 −2 |
| `feat/composer-visuals` | caret shapes and highlights | 15 | +363 −8 |

A handler that reads every key can log the whole prompt. The patch does not add a permission for it, so you may want one.

### Evidence

- All 54 end-to-end scenarios pass in the headless desktop with the real plugin. They cover operators, counts, text objects, `.` repeat, one-step undo, put through the clipboard, visual modes, Replace, ex edits, search, a command line, prompt history, mention pills and the `@` popover.
- Headless probes cover handlers that pass, throw or return a Promise, and two handlers on the same key.
- No panics or plugin errors in any run.
- Cost per key, wall time from the script runner, including the engine and rendering: about 1.7 ms on a 50-line prompt and 2.7 ms on a 1000-line one. The handler's own time is about 1 ms, the limit of the clock plugins can read.

Not measured: a real window and keyboard, IME, key auto-repeat, macOS and Windows, a slow handler, and several plugins with handlers at once. One Rust test covers the isolation of the write buffer.

### What you may prefer instead

- Binding keys by name, like the CLI's `Bind`, instead of one handler. A modal editor needs every key, including plain letters in a mode, so I think a catch-all is needed, but a layer with a binding list could carry it.
- Fewer `action`s, or none, if you would rather expose `ctx.commands.run` with stable command ids.
- A different name or capability.
