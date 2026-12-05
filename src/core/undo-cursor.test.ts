import { describe, expect, it } from "vitest"
import { createGuardRig } from "./guard-rig"
import { undoCursor } from "./undo-cursor"

describe("undoCursor", () => {
  it("is the start of the changed text", () => {
    expect(undoCursor("foo", "foo, bar", 8)).toBe(3)
    expect(undoCursor("foo; bar baz", "foo baz", 4)).toBe(3)
  })

  it("takes the placement nearest the caret when the change can slide", () => {
    expect(undoCursor("ab", "aab", 0)).toBe(0)
    expect(undoCursor("ab", "aab", 1)).toBe(1)
  })

  it("stays on a character at the end of a line", () => {
    expect(undoCursor("foobar", "foo", 3)).toBe(2)
  })

  it("is undefined when nothing changed", () => {
    expect(undoCursor("foo", "foo", 1)).toBeUndefined()
  })
})

describe("cursor after undo and redo", () => {
  it("returns to the deleted character, wherever the caret went since", async () => {
    const rig = createGuardRig("foo bar baz", { cursor: 4 })
    await rig.press("x$u")
    expect(rig.host.snapshot().cursor).toBe(4)
    await rig.press("<C-r>")
    expect(rig.host.snapshot().cursor).toBe(4)
  })

  it("puts the caret on the first restored line after undoing dd", async () => {
    const rig = createGuardRig("a\nb\nc", { cursor: 2 })
    await rig.press("ddGu")
    expect(rig.host.real).toBe("a\nb\nc")
    expect(rig.host.snapshot().cursor).toBe(2)
  })

  it("puts the caret at the start of a typed insert that is undone", async () => {
    const rig = createGuardRig("foo bar", { cursor: 3 })
    await rig.press("aXYZ<Esc>$u")
    expect(rig.host.real).toBe("foo bar")
    expect(rig.host.snapshot().cursor).toBe(3)
  })
})

// Expected positions come from Neovim: the caret goes back to where it was before the change, on the changed line.
describe("cursor after undo and redo, as Neovim does", () => {
  const text = "foo bar baz\nsecond line here\nthird"

  it("returns to the caret of the change for x, dw and r", async () => {
    for (const keys of ["x", "dw", "rZ"]) {
      const rig = createGuardRig(text, { cursor: 4 })
      await rig.press(`${keys}$u`)
      expect(rig.host.snapshot().cursor, keys).toBe(4)
      await rig.press("<C-r>")
      expect(rig.host.snapshot().cursor, keys).toBe(4)
    }
  })

  it("returns to the caret before an append, not to the typed text", async () => {
    const rig = createGuardRig(text, { cursor: 3 })
    await rig.press("aXYZ<Esc>$u")
    expect(rig.host.snapshot().cursor).toBe(3)
    await rig.press("<C-r>")
    expect(rig.host.snapshot().cursor).toBe(3)
  })

  it("returns to the caret before ciw, even from the middle of the word", async () => {
    const rig = createGuardRig(text, { cursor: 18 })
    await rig.press("ciwXX<Esc>$u")
    expect(rig.host.real).toBe(text)
    expect(rig.host.snapshot().cursor).toBe(18)
  })

  it("keeps the column of dd when the line is restored", async () => {
    const rig = createGuardRig(text, { cursor: 16 })
    await rig.press("ddggu")
    expect(rig.host.snapshot().cursor).toBe(16)
  })

  it("goes to the first non-blank of the first changed line when the caret was on a later one", async () => {
    const rig = createGuardRig("a\n  b\nc", { cursor: 6 })
    await rig.press("dku")
    expect(rig.host.real).toBe("a\n  b\nc")
    expect(rig.host.snapshot().cursor).toBe(4)
  })
})
