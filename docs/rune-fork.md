# The patched OpenCode Desktop

The Rune plugin uses `composer-keys` from the fork’s [feat/composer-decorations branch](https://github.com/barreiroleo/opencode/tree/feat/composer-decorations). This lets Vim handle plain letters and `Esc` in the composer. See the [draft upstream proposal](upstream-proposal.md).

## What the patch adds

The manifest targets fork contract 1.23 for key handling. The plugin uses `Composer.SetDecorations` when available (1.24 and later). `types/opencode.d.ts` is a verbatim copy of `packages/desktop/plugins/opencode.d.ts` from fork commit `6a2c6d7510` (1.25). The fork generates it from `packages/desktop/crates/opencode-plugin-spec/contract.json`.

```ts
// capability "composer-keys", window half. Default-deny for user and package plugins.
ctx.AddComposerKeyHandler({
  id: "vim",
  order: 0, // ascending, ties by plugin id
  // Synchronous, called for every key in the composer outside IME composition, before the host handles it.
  onKey(e: ComposerKeyEvent): ComposerKeyResult | boolean | void,
})

ComposerKeyEvent  { key, text?, shift, ctrl, alt, meta, mod, repeat, popoverOpen, anchor, focus }  // offsets in UTF-16 units
ComposerKeyResult { consume, ops?: ComposerEditOp[], selection?: {anchor, focus}, reveal?, action? }
ComposerEditOp    { kind: "replace" | "undo" | "redo", start?, stop?, text? }
// action: "submit" | "historyPrev" | "historyNext" | "newline" | "suggestNext" | "suggestPrev" | "suggestAccept"

Composer.Pills(): { start, stop, id }[]
Composer.UndoDepth(): number
Composer.ReplaceRanges(ops, selection?): boolean   // the same edits outside a key event
```

- `true`, or a result with `consume: true`, takes the key. Anything else (false, nothing, a throw, a Promise) lets it through and applies nothing.
- Consecutive `replace` ops form one undo step. A range that cuts a pill grows to cover it.
- The edits, the selection, `reveal` and `action` happen in the same key event, so a batch of keys cannot interleave with them.
- A fix for the composer toolbar: a `composer.toolbar` slot that changed was not redrawn because the host cached the region.

## Commits

```
f20d3cd2 fix(desktop): re-render the cached composer toolbar region when a composer.toolbar plugin slot changes
cc88f492 feat(desktop): add popover/selection to composer key events, key result actions and Composer.ReplaceRanges
59976f36 refactor(desktop): move composer key services into services/composer/
216c3767 fix(desktop): annotate the collected pills type in Composer.Pills
f0330c75 feat(desktop): add undo/redo edit ops, Composer.UndoDepth and Composer.Pills to composer-keys
7c3004c1 refactor(desktop): keep composer key edits in services to stay under the file-size cap
5c83f586 feat(desktop): call plugin composer key handlers first in composer_on_key_inner
8ab35ebb feat(desktop): add composer-keys contract 1.23 (AddComposerKeyHandler)
```

All paths are under `packages/desktop/`. The patch is 34 files, +889 −101. Without the files generated from the contract it is 20 files, +382 −8.

| Area | Files |
|---|---|
| Hook | `apps/desktop/src/shell/view/composer/keys.rs` (first statement of `composer_on_key_inner`) |
| Services | `apps/desktop/src/plugin_host/services/composer/{mod,keys,edit,action}.rs`, `services/mod.rs` |
| Composer service | `apps/desktop/src/plugin_host/native/browser/composer.rs` (`Pills`, `UndoDepth`, `ReplaceRanges`) |
| Capability | `crates/opencode-plugin-runtime/src/{capabilities,contribs,dormant}.rs`, `apps/desktop/src/plugin_host/{bridge/ctx,runtime/trust,scopes}.rs`, `crates/opencode-i18n/locales/rune/en.json` |
| Toolbar fix | `apps/desktop/src/plugin_host/{mod.rs,ui/slots.rs,ui/slots/panel_slots.rs}`, `apps/desktop/src/shell/view/composer/toolbar.rs` |
| Contract | `crates/opencode-plugin-spec/contract.json`, regenerated `crates/opencode-plugin-spec/docs/api.md`, `crates/opencode-plugin-spec/src/generated/*`, `crates/opencode-plugin-runtime/src/generated/*`, `plugins/opencode.d.ts`, `plugins/plugin.schema.json` |

After editing `contract.json`, regenerate with `cargo run -p opencode-plugin-spec -- --write` and check with `-- --check`.

## Build and run

Clone the fork with `git clone --branch feat/composer-decorations --single-branch https://github.com/barreiroleo/opencode`.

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
| `npm test` | vitest, 50 files and 756 tests. The engine, the core, the Rune host with fake services, and Neovim parity where `nvim` is on the PATH |
| `npm run typecheck` | the plugin, the Rune plugin (`tsconfig.rune.json`) and the e2e folder |
| `npm run build:rune` | `dist/rune-plugin/opencode-desktop-vim/{plugin.toml,init.js}` |
| `npm run build:engine-bundle`, `npm run check:psychoscript` | the engine bundle, and a scan for constructs Psychoscript rejects |
| `e2e-rune/run.sh [names]` | the scenarios in the headless patched Desktop. Set `BIN` and `FORK` to the binary and the fork's `packages/desktop` |
| `scripts/run-psychoscript-suite.sh` | the host-neutral tests inside Psychoscript. It needs cargo and `tools/psychoscript-suite/Cargo.lock` pins its oxc and psychoscript versions |

## Verified and not verified

Verified in the headless patched app: 42 of the 43 e2e scenarios pass (the one failure is scenario 16, see the README), with no panics and no plugin errors in any log. In a spike with the engine, 2000 `j` keys sent in one batch arrived in order and cost about 1.7 ms per key on a 50-line prompt and 2.7 ms on a 1000-line one, wall time from the script runner including host rendering. The handler's own time is about 1 ms, the resolution of the clock available to plugins. With a command line open, 2000 typed characters cost about 1.8 ms each, measured the same way.

The scenarios 40-43 (empty `:`, search count and wrap) pass in the app, and their messages match `nvim --clean` apart from Neovim's right-alignment padding.

Not verified:

- A real window, a real keyboard, IME and key auto-repeat. Only the headless script runner was used.
- A handler that is slow, throws or returns a Promise. By reading the code they pass the key through, but they were not run.
- Denying `composer-keys` to a user or package plugin, and several handlers ordered together.
- Selections over emoji (UTF-16 surrogates) and over pills.
- macOS and Windows.
- The full `scripts/clippy.sh` of the fork. Without `-D warnings` nothing points at the patched files, and there are no Rust tests for the patch.
- Caret, highlight and mode colour rendering. The tree dump does not show them, so the decoration scenarios (44, 45 and 50-53) check the text and the absence of the yank note, and the painted ranges need a look at the `.png`.

## Decorations (contract 1.24)

The plugin paints through two host calls. A key result may carry `decor`, and `Composer.SetDecorations(decor)` sets the same value outside a key. Both take `ComposerDecorations`, which is `{ block?: boolean, ranges?: { start, end, kind: "visual" | "yank" | "search" }[] }` in UTF-16 code units, half open. `{}` clears everything, and an absent `decor` leaves what is painted unchanged.

- `block` is true in normal mode and in visual block, where the engine's caret is collapsed. It is false in insert mode and in `v` and `V`, which keep the native selection.
- In visual block the ranges are one `visual` range per line. They come from the engine in encoded units and are mapped with the recording shadow, so a range covers whole graphemes and whole pills.
- A yank adds `yank` ranges. The plugin ends the flash 250 ms later with `SetDecorations`, from a host timer that every later key, blur or reset cancels. `yankFlash: false` sends no yank ranges.
- A search adds `search` ranges, one per match of the core's query, line by line, at most 500, from the same regex the core searches with. They are sent before the `visual` and `yank` ranges, and the plugin expects the host to paint later ranges over earlier ones. They are mapped with the recording shadow like the other ranges, and are also resent after a deferred edit, when focus returns and when the flash ends. A host that does not know the `search` kind must ignore it.
- Only changes are sent. Blur, reset, disabling the plugin and a route change clear the decorations, and focus brings the block caret back.
- A host without `Composer.SetDecorations` is detected at load. The plugin then sends no `decor` and keeps the yank note.
