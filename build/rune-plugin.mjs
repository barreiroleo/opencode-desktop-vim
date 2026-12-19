// Bundles the Rune plugin (src/host/rune/init.ts) to gui/init.js and copies gui/plugin.toml and init.js to
// dist/rune-plugin/opencode-desktop-vim/, a folder that holds exactly one plugin so `--plugin-dir` can point at its parent.
// Run: node build/rune-plugin.mjs
import { cpSync, mkdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { build } from "esbuild"
import { ROOT, psychoscriptOptions } from "./engine-bundle.mjs"

const MAX_BYTES = 2 * 1024 * 1024
const entry = join(ROOT, "src/host/rune/init.ts")
const outfile = join(ROOT, "gui/init.js")
const pluginDir = join(ROOT, "dist/rune-plugin/opencode-desktop-vim")

await build(psychoscriptOptions({ entryPoints: [entry], outfile }))

const size = statSync(outfile).size
if (size >= MAX_BYTES) throw new Error(`gui/init.js is ${size} bytes, the host limit is ${MAX_BYTES}`)

mkdirSync(pluginDir, { recursive: true })
cpSync(outfile, join(pluginDir, "init.js"))
cpSync(join(ROOT, "gui/plugin.toml"), join(pluginDir, "plugin.toml"))
console.log(`gui/init.js ${size} bytes; plugin folder ${pluginDir}`)
