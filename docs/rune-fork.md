# The patched OpenCode Desktop

Build [dev-vim](https://github.com/barreiroleo/opencode/tree/dev-vim) for the complete plugin API. It merges three branches based on upstream `dev`:

- `feat/composer-keys` lets plugins handle keystrokes and trigger composer actions.
- `feat/composer-edits` adds range edits, undo history and mention pill positions.
- `feat/composer-visuals` adds native caret shapes and highlights.

Each branch builds independently. The keys branch buffers composer writes during a handler. The edits and visuals branches use the same scheduling function, `composer_write`.

## What the patch adds

`dev-vim` exposes contract 1.24. The plugin checks `event.bufferedWrites` because earlier builds used the same version for a different key result. Without that flag, the plugin returns edits and decorations in the legacy result.

```ts
ctx.AddComposerKeyHandler({
  id: "vim",
  order: 0, // ascending, ties by plugin id
  // IME composition, pending key sequences and keys consumed by overlays bypass this handler.
  onKey(e: ComposerKeyEvent): ComposerKeyResult | boolean | void,
})

ComposerKeyEvent  { key, text?, shift, ctrl, alt, meta, mod, repeat, bufferedWrites, popoverOpen, anchor, focus }
ComposerKeyResult { consume, action? }
ComposerEditOp    { kind: "replace" | "undo" | "redo", start?, stop?, text? }
// action: "submit" | "historyPrev" | "historyNext" | "newline" | "suggestNext" | "suggestPrev" | "suggestAccept"

Composer.Pills(): { start, stop, id }[]
Composer.UndoDepth(): number
Composer.ReplaceRanges(ops, selection?): boolean
Composer.SetDecorations(decor): void
```

- Without registered handlers, the host skips plugin dispatch. It caches that decision until the plugin list or contributions change.
- Each handler reads the original prompt. Only `true` or `consume: true` commits its buffered writes. Passing, throwing or returning a Promise discards them. This guarantee excludes unrelated side effects.
- Consecutive `replace` ops form one undo step. A range that cuts a pill grows to cover it.
- The host applies writes in call order before running `action`. Outside key handlers, composer writes run on the next host poll.

## Commits

Run `git log --first-parent --merges --oneline dev-vim` to inspect the integration merges. All paths below are relative to `packages/desktop/`.

| Area | Files |
|---|---|
| Hook | `apps/desktop/src/shell/view/composer/keys.rs` (`composer_on_key_inner`) |
| Services | `apps/desktop/src/plugin_host/services/composer/{mod,keys,edit,ranges,action}.rs`, `services/mod.rs` |
| Write buffer | `apps/desktop/src/plugin_host/bridge/{cx,key_writes}.rs` |
| Composer service | `apps/desktop/src/plugin_host/native/browser/composer.rs` (`Pills`, `UndoDepth`, `ReplaceRanges`) |
| Decorations | `apps/desktop/src/plugin_host/services/composer/decor.rs`, `crates/session-view/src/composer/decor.rs` |
| Contract | `crates/opencode-plugin-spec/contract.json`, regenerated `crates/opencode-plugin-spec/docs/api.md`, `crates/opencode-plugin-spec/src/generated/*`, `crates/opencode-plugin-runtime/src/generated/*`, `plugins/opencode.d.ts`, `plugins/plugin.schema.json` |

After editing `contract.json`, regenerate with `cargo run -p opencode-plugin-spec -- --write` and check with `-- --check`.

## Build and run

Clone the fork with `git clone --branch dev-vim https://github.com/barreiroleo/opencode.git`.

For daily use, run this command from `packages/desktop` with Rust installed. The stable channel uses `~/.local/share/rune-opencode.stable` on Linux. Without it, Desktop opens the development profile and your active projects may appear to be missing.

```sh
OPENCODE_RUNE_BUILD_CHANNEL=stable cargo build --locked --profile release-thin -p opencode-desktop --bin opencode-desktop
```

For development and end-to-end tests, build with `knobs` in the same directory:

```sh
OPENCODE_RUNE_BUNDLE_I18N=1 cargo build --profile dev-fast -p opencode-desktop --no-default-features --features knobs
```

The first build took about 5 minutes with 8 jobs, an incremental one about 20 seconds. The system peaked at 23 GB of used memory during the first build, so cap it. The author runs cargo through `systemd-run --user --scope -p MemoryHigh=7G -p MemoryMax=9G -p CPUQuota=1400% nice -n 10` with `CARGO_BUILD_JOBS=8`. A separate `CARGO_TARGET_DIR` and `CARGO_HOME` keep the checkout clean. They took 8.6 GB and 0.9 GB.

Run it with the plugin built by `npm run build:rune`. `--plugin-dir` scans subfolders, so it points at the folder that holds the plugin:

```sh
target/dev-fast/opencode-desktop --plugin-dir /path/to/opencode-desktop-vim/dist/rune-plugin
```

Headless runs add `--fixture apps/desktop/assets/fixture.json --scene session --script <script.json> --tree <out.json>`, see [e2e-rune/README.md](../e2e-rune/README.md).

## Tests

| Command | What it checks |
|---|---|
| `npm test` | Vitest checks the engine, core and Rune host with fake services. Neovim parity tests run when `nvim` is on the PATH. |
| `npm run typecheck` | the plugin, the Rune plugin (`tsconfig.rune.json`) and the e2e folder |
| `npm run build:rune` | `dist/rune-plugin/opencode-desktop-vim/{plugin.toml,init.js}` |
| `npm run build:engine-bundle`, `npm run check:psychoscript` | the engine bundle, and a scan for constructs Psychoscript rejects |
| `e2e-rune/run.sh [names]` | the scenarios in the headless patched Desktop. Set `BIN` and `FORK` to the binary and the fork's `packages/desktop` |
| `scripts/run-psychoscript-suite.sh` | the host-neutral tests inside Psychoscript. It needs cargo and `tools/psychoscript-suite/Cargo.lock` pins its oxc and psychoscript versions |

## Verified and not verified

All 54 end-to-end scenarios passed on `dev-vim` commit `f179f7ed4a` with no panics. They also passed on `11271d659b`, which uses the legacy key result.

Separate headless probes confirmed that the host discards the writes of a handler that passes, throws or returns a Promise, and then runs the next handler. They also covered writes committed before `submit`, native typing without handlers and a handler registered after startup.

In a spike with the engine, 2000 `j` keys sent in one batch arrived in order and cost about 1.7 ms per key on a 50-line prompt and 2.7 ms on a 1000-line one, wall time from the script runner including host rendering. The handler's own time is about 1 ms, the resolution of the clock available to plugins. With a command line open, 2000 typed characters cost about 1.8 ms each, measured the same way.

The scenarios 40-43 (empty `:`, search count and wrap) pass in the app, and their messages match `nvim --clean` apart from Neovim's right-alignment padding.

Not verified:

- A real window, a real keyboard, IME and key auto-repeat. Only the headless script runner was used.
- A slow handler, and handlers from several plugins at once. The probes registered two handlers in one plugin.
- Selections over emoji (UTF-16 surrogates) and over pills.
- macOS and Windows.
- The full `scripts/clippy.sh` of the fork. Without `-D warnings` nothing points at the patched files. The only Rust test for the patch covers the isolation of the write buffer.
- Caret, highlight and mode colour rendering. The tree dump does not show them, so the decoration scenarios (44, 45 and 50-53) check the text and the absence of the yank note, and the painted ranges need a look at the `.png`.

## Decorations (contract 1.24)

Call `Composer.SetDecorations(decor)` to replace the plugin’s decorations. Pass `{}` to clear them. When a key passes, the host discards the handler’s writes, so the plugin sends any change from a timer after the event.

`ComposerDecorations` accepts `block`, `underline` and up to 1,024 `ranges`. Each range has a `start`, an exclusive `end` in UTF-16 code units and a `kind` of `visual`, `yank` or `search`.

- `underline` marks the character that Replace mode will overwrite.
- `block` is true in normal mode and in visual block, where the engine's caret is collapsed. It is false in insert mode and in `v` and `V`, which keep the native selection.
- In visual block the ranges are one `visual` range per line. They come from the engine in encoded units and are mapped with the recording shadow, so a range covers whole graphemes and whole pills.
- A yank adds `yank` ranges. The plugin ends the flash 250 ms later with `SetDecorations`, from a host timer that every later key, blur or reset cancels. `yankFlash: false` sends no yank ranges.
- A search adds `search` ranges, one per match of the core's query, line by line, at most 500, from the same regex the core searches with. They are sent before the `visual` and `yank` ranges, and the plugin expects the host to paint later ranges over earlier ones. They are mapped with the recording shadow like the other ranges, and are also resent after a deferred edit, when focus returns and when the flash ends. A host that does not know the `search` kind must ignore it.
- Only changes are sent. Blur, reset, disabling the plugin and a route change clear the decorations, and focus brings the block caret back.
- A host without `Composer.SetDecorations` is detected at load. The plugin then sends no `decor` and keeps the yank note.
