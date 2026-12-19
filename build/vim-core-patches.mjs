// An esbuild plugin that patches @replit/codemirror-vim-core's vim.js while it is bundled, so node_modules stays untouched.
// Psychoscript, the Rune plugin runtime, lacks a few constructs that vim.js uses. Every patch declares how many
// times it must match. A library bump that moves or rewrites one of them makes the build fail instead of
// silently shipping a broken engine. Line numbers refer to @replit/codemirror-vim-core 0.1.0.
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))

/** The `window`, `navigator` and `document` stubs vim.js needs. See the file for which vim.js lines use them. */
export const stubsBanner = readFileSync(join(here, "psychoscript-stubs.js"), "utf8")

/** Matches vim.js whatever the directory layout of node_modules. */
export const VIM_CORE_FILTER = /codemirror-vim-core[\\/]vim\.js$/

export const PATCHES = [
  {
    name: "ChangeQueue becomes a class",
    // vim.js:1367. It is the only plain function that vim.js calls with `new`, and Psychoscript rejects `new` on
    // plain functions. A class with the same two fields behaves the same.
    find: /function ChangeQueue\(\) \{\s*this\.removed = \[\];\s*this\.inserted = "";\s*\}/g,
    replace: 'class ChangeQueue { constructor() { this.removed = []; this.inserted = ""; } }',
    count: 1,
  },
  {
    name: "cursorMin and cursorMax spread their arguments",
    // vim.js:3707 and vim.js:3715, reachable from vim.js:2903. Psychoscript has no `arguments.slice` through
    // `Array.prototype.slice.call`. The spread gives the same array.
    find: /Array\.prototype\.slice\.call\(arguments, 1\)/g,
    replace: "[...arguments].slice(1)",
    count: 2,
  },
]

export function applyPatches(source, patches = PATCHES) {
  let result = source
  for (const patch of patches) {
    const matches = result.match(patch.find)?.length ?? 0
    if (matches !== patch.count) {
      throw new Error(`vim.js patch "${patch.name}" matched ${matches} times, expected ${patch.count}. Did @replit/codemirror-vim-core change?`)
    }
    result = result.replace(patch.find, patch.replace)
  }
  return result
}

export const vimCorePatches = {
  name: "vim-core-patches",
  setup(build) {
    build.onLoad({ filter: VIM_CORE_FILTER }, (args) => ({
      contents: applyPatches(readFileSync(args.path, "utf8")),
      loader: "js",
    }))
  },
}
