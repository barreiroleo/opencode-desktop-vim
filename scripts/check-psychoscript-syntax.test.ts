// @vitest-environment node
import { describe, expect, it } from "vitest"
import { checkBundle, checkRepo, checkSource } from "./check-psychoscript-syntax.mjs"

describe("Psychoscript syntax check", () => {
  it("finds nothing in the core, the engines and their bundle", async () => {
    expect(await checkRepo()).toEqual([])
  })

  it.each([
    ["class A { #x = 1 }", "private #field"],
    ["class A { static { A.y = 1 } }", "static block"],
    ["const s = Symbol('x')", "Symbol()"],
    ["new Intl.Segmenter()", "Intl"],
    ["const t = new EventTarget()", "EventTarget"],
    ["document.createElement('a')", "DOM global"],
    ["function Box() { this.a = 1 }\nconst b = new Box()", "new on plain function"],
  ])("flags %s", async (source, rule) => {
    expect((await checkSource(source)).join("\n")).toContain(rule)
  })

  it("ignores comments and strings", async () => {
    expect(await checkSource("// Symbol, Intl, #x\nconst s = 'document Proxy'")).toEqual([])
  })

  it("flags arguments.slice.call in a bundle", async () => {
    expect(await checkBundle("function f() { return Array.prototype.slice.call(arguments, 1) }")).toHaveLength(1)
  })
})
