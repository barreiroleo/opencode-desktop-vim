import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const ROOT = join(import.meta.dirname, "..")
const DOM = /\b(document|window|HTMLElement)\b/

const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return path.endsWith(".ts") && !path.endsWith(".test.ts") ? [path] : []
  })

/** The code of a file without comments and strings, which may well talk about windows. */
const code = (path: string) =>
  readFileSync(path, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "")
    .replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""')

describe("host-neutral code", () => {
  it.each(["core", "engines"])("src/%s does not reference the DOM", (folder) => {
    const offenders = sources(join(ROOT, folder)).filter((path) => DOM.test(code(path)))
    expect(offenders).toEqual([])
  })
})
