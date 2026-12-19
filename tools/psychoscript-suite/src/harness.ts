// A minimal vitest stand-in (describe, it, expect, vi) so the Node test files run unchanged in Psychoscript.
// It covers the subset the host-neutral suites use. An unsupported matcher fails the test with a TypeError,
// so a new test using one tells the author to extend this file.
type Fn = () => any
interface Case {
  name: string
  fn: Fn
  before: Fn[]
  after: Fn[]
}

const cases: Case[] = []
const names: string[] = []
const befores: Fn[][] = [[]]
const afters: Fn[][] = [[]]

function suite(name: string, body: () => void) {
  names.push(name)
  befores.push([])
  afters.push([])
  body()
  names.pop()
  befores.pop()
  afters.pop()
}

const format = (name: string, args: any[]) => {
  let i = 0
  return name.replace(/%[sjdi]/g, () => JSON.stringify(args[i++]))
}
const rows = (table: any[]) => table.map((row) => (Array.isArray(row) ? row : [row]))

function addCase(name: string, fn: Fn) {
  cases.push({ name: [...names, name].join(" > "), fn, before: befores.flat(), after: afters.flat() })
}

const eachOf = (register: (name: string, fn: any) => void) => (table: any[]) => (name: string, fn: (...a: any[]) => any) => {
  for (const args of rows(table)) register(format(name, args), () => fn(...args))
}

export const describe: any = suite
describe.each = (table: any[]) => (name: string, fn: (...a: any[]) => any) => {
  for (const args of rows(table)) suite(format(name, args), () => fn(...args))
}
describe.skipIf = (skip: boolean) => (skip ? () => {} : describe)

export const it: any = addCase
it.each = eachOf(addCase)
export const test = it
export const beforeEach = (fn: Fn) => befores[befores.length - 1]!.push(fn)
export const afterEach = (fn: Fn) => afters[afters.length - 1]!.push(fn)

const ASYMMETRIC = "__asymmetric"
const asymmetric = (test: (actual: any) => boolean) => ({ [ASYMMETRIC]: test })
const isAsymmetric = (v: any) => !!v && typeof v === "object" && typeof v[ASYMMETRIC] === "function"

function equal(a: any, b: any): boolean {
  if (isAsymmetric(b)) return b[ASYMMETRIC](a)
  if (a === b) return true
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return a !== a && b !== b
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const ka = Object.keys(a).filter((k) => a[k] !== undefined)
  const kb = Object.keys(b).filter((k) => b[k] !== undefined)
  return ka.length === kb.length && ka.every((k) => equal(a[k], b[k]))
}

const subset = (a: any, b: any): boolean =>
  isAsymmetric(b) || typeof b !== "object" || !b ? equal(a, b) : !!a && Object.keys(b).every((k) => subset(a[k], b[k]))

const show = (v: any) => {
  try {
    return JSON.stringify(v)
  } catch {
    return String(v)
  }
}

function matchers(actual: any, negated: boolean) {
  const check = (passed: boolean, message: string) => {
    if (passed === negated) throw new Error((negated ? "not " : "") + message)
  }
  return {
    toBe: (e: any) => check(Object.is(actual, e), `expected ${show(actual)} toBe ${show(e)}`),
    toEqual: (e: any) => check(equal(actual, e), `expected ${show(actual)} toEqual ${show(e)}`),
    toMatchObject: (e: any) => check(subset(actual, e), `expected ${show(actual)} toMatchObject ${show(e)}`),
    toBeUndefined: () => check(actual === undefined, `expected ${show(actual)} undefined`),
    toContain: (e: any) => check(actual.includes(e), `expected ${show(actual)} toContain ${show(e)}`),
    toHaveLength: (n: number) => check(actual.length === n, `expected length ${actual.length} == ${n}`),
    toBeLessThan: (n: number) => check(actual < n, `expected ${actual} < ${n}`),
    toMatch: (r: any) => check(typeof r === "string" ? actual.includes(r) : r.test(actual), `expected ${show(actual)} toMatch ${r}`),
    toThrow: () => {
      let threw = false
      try {
        actual()
      } catch {
        threw = true
      }
      check(threw, "expected a throw")
    },
    toHaveBeenCalled: () => check(actual.calls.length > 0, "expected a call"),
    toHaveBeenCalledTimes: (n: number) => check(actual.calls.length === n, `expected ${n} calls, got ${actual.calls.length}`),
  }
}

export function expect(actual: any) {
  const m: any = matchers(actual, false)
  m.not = matchers(actual, true)
  return m
}
expect.stringMatching = (pattern: RegExp | string) => asymmetric((a) => typeof a === "string" && (typeof pattern === "string" ? a.includes(pattern) : pattern.test(a)))

function mock(impl?: (...a: any[]) => any) {
  const f: any = (...a: any[]) => {
    f.calls.push(a)
    return impl ? impl(...a) : undefined
  }
  f.calls = []
  f.mock = { calls: f.calls }
  f.mockImplementation = (i: any) => ((impl = i), f)
  f.mockReturnValue = (r: any) => ((impl = () => r), f)
  return f
}

export const vi = {
  fn: mock,
  spyOn(object: any, key: string) {
    const original = object[key].bind(object)
    const spy = mock(original)
    object[key] = spy
    spy.mockRestore = () => {
      object[key] = original
    }
    return spy
  },
}

/** Runs every registered test. Returns `pass N/M` followed by one line per failure. */
export async function run() {
  let passed = 0
  const failures: string[] = []
  for (const c of cases) {
    try {
      for (const before of c.before) await before()
      await c.fn()
      for (const after of c.after) await after()
      passed++
    } catch (e: any) {
      failures.push(c.name + " :: " + String((e && e.message) || e).slice(0, 200))
    }
  }
  return `pass ${passed}/${cases.length}\n` + failures.join("\n")
}
