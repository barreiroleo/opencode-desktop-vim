// Bundles the Node-independent vitest files of src/core and src/engines into one script for Psychoscript.
// `vitest` resolves to the harness. Run: node tools/psychoscript-suite/build-suite.mjs [outfile]
import { build } from "esbuild"
import { mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"
import { psychoscriptOptions, ROOT } from "../../build/engine-bundle.mjs"

const here = dirname(fileURLToPath(import.meta.url))

/** Files that need Node or Neovim, so they cannot run in Psychoscript. */
const EXCLUDED = ["src/engines/contract/parity.test.ts", "src/core/dom-free.test.ts"]

/**
 * setTimeout for the tests and the core. It fires after a number of microtask turns, so that work the engine
 * chains on promises (clipboard reads) finishes before a test's `await setTimeout(0)` returns, as a real
 * macrotask would. Nothing here depends on real time.
 */
const TIMERS = `
var __timers = 0;
var setTimeout = function (fn) {
  var id = ++__timers;
  var turn = Promise.resolve();
  for (var i = 0; i < 20; i++) turn = turn.then(function () {});
  turn.then(function () { fn() });
  return id;
};
var clearTimeout = function () {};
`

const testFiles = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return testFiles(path)
    return path.endsWith(".test.ts") ? [path] : []
  })

export function suiteFiles() {
  return ["core", "engines"]
    .flatMap((folder) => testFiles(join(ROOT, "src", folder)))
    .filter((path) => !EXCLUDED.includes(relative(ROOT, path)))
    .sort()
}

export async function buildSuite(outfile = join(ROOT, "dist/psychoscript-suite/suite.js")) {
  const scratch = join(ROOT, "dist/psychoscript-suite")
  mkdirSync(scratch, { recursive: true })
  const entry = join(scratch, "entry.ts")
  const imports = suiteFiles().map((path) => `import ${JSON.stringify(path)}`)
  writeFileSync(entry, [...imports, `export { run } from ${JSON.stringify(join(here, "src/harness.ts"))}`, ""].join("\n"))
  const options = psychoscriptOptions({ banner: TIMERS, entryPoints: [entry], outfile, format: "iife", globalName: "__vim" })
  options.alias = { ...options.alias, vitest: join(here, "src/harness.ts") }
  await build(options)
  return outfile
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = await buildSuite(process.argv[2])
  console.log(`${suiteFiles().length} test files bundled into ${file}`)
}
