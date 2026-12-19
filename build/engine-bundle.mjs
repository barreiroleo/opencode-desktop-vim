// Bundles the engine and the core into one CommonJS es2021 file for Psychoscript. Used by the Rune plugin and by
// the suite runner (tools/psychoscript-suite). Run: node build/engine-bundle.mjs [outfile]
import { build } from "esbuild"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { stubsBanner, vimCorePatches } from "./vim-core-patches.mjs"

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")

/** esbuild options shared by every Psychoscript bundle. `banner` is appended after the stubs. */
export function psychoscriptOptions({ banner = "", ...extra } = {}) {
  return {
    bundle: true,
    format: "cjs",
    target: "es2021",
    platform: "neutral",
    mainFields: ["module", "main"],
    external: ["@opencode/*", "@rune/*"],
    alias: { "@replit/codemirror-vim-core": join(ROOT, "node_modules/@replit/codemirror-vim-core/vim.js") },
    banner: { js: stubsBanner + banner },
    plugins: [vimCorePatches],
    logLevel: "info",
    ...extra,
  }
}

export function buildEngineBundle(outfile = join(ROOT, "dist/engine-bundle.cjs")) {
  return build(psychoscriptOptions({ entryPoints: [join(ROOT, "src/engine-entry.ts")], outfile }))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await buildEngineBundle(process.argv[2])
