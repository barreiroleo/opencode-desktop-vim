# Running the engine in Psychoscript

The Rune plugin runtime executes plugins in Psychoscript. The engine (`src/engines`) and the core (`src/core`) run unchanged in Node and in Psychoscript. Three things keep that true.

## Rules for `src/core` and `src/engines`

- No object cycles between plain objects or class instances. Psychoscript walks values and rejects cycles. Use a closure or a `Map` key to break a back-reference (`markers.ts` does).
- No `Intl`, `EventTarget`, `Event`, DOM globals, `Symbol`, `Proxy`, `Reflect`, `eval`, `globalThis`, `#private` fields or `static {}` blocks.
- No `new` on plain functions. Use classes.
- Graphemes are split by `src/core/graphemes.ts`, not `Intl.Segmenter`.

`npm run check:psychoscript` scans the sources and the bundle for these. It runs as a vitest test too.

## The vim.js patches

`build/vim-core-patches.mjs` is an esbuild plugin that rewrites `@replit/codemirror-vim-core/vim.js` as it is bundled. `node_modules` stays untouched. Each patch states how many matches it needs, and the build fails if the count differs, for example after a library bump.

| Patch | vim.js (0.1.0) | Why |
|---|---|---|
| `function ChangeQueue` becomes a class | 1367 | Psychoscript rejects `new` on a plain function. |
| `Array.prototype.slice.call(arguments, 1)` becomes `[...arguments].slice(1)` (2 matches) | 3707, 3715 | The `slice.call(arguments)` form is not supported. Reached from 2903. |

`build/psychoscript-stubs.js` is the banner that declares `window`, `navigator.clipboard` and `document` for vim.js (lines 961-984, 1516, 3254, 5281). Each stub lists the vim.js lines that need it.

## Bundle and suite

```sh
npm run build:engine-bundle          # dist/engine-bundle.cjs, CommonJS es2021, used by the Rune plugin
scripts/run-psychoscript-suite.sh    # bundles the host-neutral tests, builds the runner, runs them
```

`tools/psychoscript-suite` holds the Rust runner, pinned to the psychoscript revision of the Rune fork, and a minimal vitest stand-in (`src/harness.ts`). The suite excludes the tests that need Node or Neovim (`parity.test.ts`, `dom-free.test.ts`). A test that uses a vitest feature the harness lacks fails with a TypeError, so extend the harness then.

Set `CARGO` to a wrapper and `CARGO_TARGET_DIR` to move the build. `SKIP_CARGO_BUILD=1` reuses a built runner.
