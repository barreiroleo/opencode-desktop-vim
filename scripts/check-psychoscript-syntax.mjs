// Scans the host-neutral sources and the engine bundle for constructs Psychoscript does not run.
// The list comes from the engine spike (see docs/psychoscript.md). Run: node scripts/check-psychoscript-syntax.mjs
// It cannot see object cycles at runtime. The suite in tools/psychoscript-suite catches those.
import { build, transform } from "esbuild"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { psychoscriptOptions } from "../build/engine-bundle.mjs"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..")

/** Constructs rejected or missing in Psychoscript, checked on the code of the sources and of the bundle. */
const COMMON = [
  ["Symbol()", /\bSymbol\b/],
  ["Proxy", /\bProxy\b/],
  ["Reflect", /\bReflect\b/],
  ["eval", /\beval\s*\(/],
  ["Function constructor", /\bnew\s+Function\b/],
  ["globalThis", /\bglobalThis\b/],
  ["Intl", /\bIntl\b/],
  ["EventTarget", /\bEventTarget\b/],
  ["Event constructor", /\bnew\s+(Custom)?Event\b/],
  ["arguments.slice.call", /\.slice\.call\(\s*arguments/],
]

/** Syntax that esbuild lowers for the bundle, so only the sources are checked. */
const SOURCE_ONLY = [
  ["private #field", /(^|[^\w$"'`])#[A-Za-z_$][\w$]*/],
  ["static block", /\bstatic\s*\{/],
  ["DOM global", /\b(document|window|navigator|HTMLElement)\b/],
]

/** The code of a file without comments and string contents. */
async function codeOf(source, loader) {
  const { code } = await transform(source, { loader, target: "esnext", legalComments: "none" })
  return code.replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""')
}

const lines = (code) => code.split("\n")

function scan(code, rules) {
  const found = []
  for (const [name, pattern] of rules) {
    const hit = lines(code).find((line) => pattern.test(line))
    if (hit) found.push(`${name}: ${hit.trim().slice(0, 100)}`)
  }
  return found
}

/** `new Name(...)` where `Name` is a plain function: Psychoscript rejects it. Classes are fine. */
function newOnPlainFunctions(code) {
  const plain = new Set([...code.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]))
  const used = [...code.matchAll(/\bnew\s+([A-Za-z_$][\w$]*)\s*[(;,)]/g)].map((m) => m[1])
  return [...new Set(used.filter((name) => plain.has(name)))].map((name) => `new on plain function: ${name}`)
}

const sources = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return path.endsWith(".ts") && !path.endsWith(".test.ts") ? [path] : []
  })

export async function checkSource(source) {
  const code = await codeOf(source, "ts")
  return [...scan(code, [...COMMON, ...SOURCE_ONLY]), ...newOnPlainFunctions(code)]
}

/** The bundle without its stub banner, which declares window, navigator and document on purpose. */
export async function checkBundle(bundle) {
  const code = await codeOf(bundle, "js")
  return [...scan(code, COMMON), ...newOnPlainFunctions(code)]
}

export async function checkRepo() {
  const problems = []
  for (const folder of ["core", "engines"]) {
    for (const path of sources(join(ROOT, "src", folder))) {
      for (const problem of await checkSource(readFileSync(path, "utf8"))) problems.push(`${relative(ROOT, path)}: ${problem}`)
    }
  }
  const { outputFiles } = await build(
    psychoscriptOptions({ entryPoints: [join(ROOT, "src/engine-entry.ts")], outfile: "bundle.cjs", write: false, logLevel: "silent" }),
  )
  for (const problem of await checkBundle(outputFiles[0].text)) problems.push(`engine bundle: ${problem}`)
  return problems
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = await checkRepo()
  for (const problem of problems) console.error(problem)
  if (problems.length > 0) process.exit(1)
  console.log("no Psychoscript-incompatible constructs found")
}
