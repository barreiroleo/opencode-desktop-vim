import { format } from "node:util"
import { it } from "vitest"
import { createRig, type EngineId, type Rig, type RigOptions } from "./rig"
import { KNOWN_FAILURES } from "./known-failures"

export const ENGINES: EngineId[] = ["vimee", "cmvim"]

type Body = () => unknown

/** `it.each` for tests whose name is listed in `known`: those run as `it.fails`, so a fix shows up as a failure to unlist. */
function each(known: ReadonlySet<string>) {
  const pick = (name: string) => (known.has(name) ? it.fails : it)
  /** Rows are tuples (several arguments) or single values, like vitest's. */
  function table<T extends readonly unknown[] | [unknown]>(rows: readonly T[]): (title: string, fn: (...args: T) => unknown) => void
  function table<T>(rows: readonly T[]): (title: string, fn: (arg: T) => unknown) => void
  function table(rows: readonly unknown[]) {
    return (title: string, fn: (...args: unknown[]) => unknown) => {
      for (const row of rows) {
        const args = Array.isArray(row) ? row : [row]
        const name = format(title, ...args)
        pick(name)(name, () => fn(...args))
      }
    }
  }
  return table
}

/** The engine contract suites run once per engine. Known gaps of an engine are listed in known-failures.ts. */
export function contract(engine: EngineId) {
  const known = KNOWN_FAILURES[engine]
  const test = (name: string, fn: Body) => (known.has(name) ? it.fails : it)(name, fn)
  return {
    it: Object.assign(test, { each: each(known) }),
    createRig: (text = "", options: RigOptions = {}): Rig => createRig(text, { ...options, engine }),
  }
}
