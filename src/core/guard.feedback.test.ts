import { describe, expect, it } from "vitest"
import { createGuardRig } from "./guard-rig"
import { NEWEST_CHANGE, OLDEST_CHANGE } from "./guard-keys"

describe("pending keys", () => {
  it("shows the count, operator and register while a command waits", async () => {
    const rig = createGuardRig("one two three", { cursor: 0 })
    await rig.press('2d')
    expect(rig.keys.at(-1)).toBe("2d")
    await rig.press("w")
    expect(rig.keys.at(-1)).toBe("")
    await rig.press('"a')
    expect(rig.keys.at(-1)).toBe('"a')
    await rig.press("<Esc>")
    expect(rig.keys.at(-1)).toBe("")
  })

  it("shows a swallowed command line, and closes it with Backspace on an empty one", async () => {
    const rig = createGuardRig("foo", { cursor: 0 })
    await rig.press(":s/a")
    expect(rig.lines.at(-1)).toEqual({ prefix: ":", value: "s/a", cursor: 3 })
    expect(rig.keys.at(-1)).toBe("")
    await rig.press("<CR>")
    expect(rig.lines.at(-1)).toBeUndefined()
    await rig.press(":a<BS><BS>")
    expect(rig.lines.at(-1)).toBeUndefined()
    expect(rig.guard.pending()).toBe(false)
  })

  it("shows Ctrl-R in insert mode until its register is typed", async () => {
    const rig = createGuardRig("", { mode: "insert" })
    await rig.press("<C-r>")
    expect(rig.keys.at(-1)).toBe("^R")
    await rig.press("a")
    expect(rig.keys.at(-1)).toBe("")
  })
})

describe("undo messages", () => {
  it("reports an undo with nothing left to undo", async () => {
    const rig = createGuardRig("abc", { cursor: 0 })
    await rig.press("u")
    expect(rig.messages).toEqual([OLDEST_CHANGE])
    await rig.press("x")
    await rig.press("uu")
    expect(rig.messages).toEqual([OLDEST_CHANGE, OLDEST_CHANGE])
  })

  it("reports a redo with nothing left to redo", async () => {
    const rig = createGuardRig("abc", { cursor: 0 })
    await rig.press("<C-r>")
    expect(rig.messages).toEqual([NEWEST_CHANGE])
    await rig.press("xu<C-r><C-r>")
    expect(rig.messages).toEqual([NEWEST_CHANGE, NEWEST_CHANGE])
  })

  it("stays quiet when the undo changed the text, with a count too", async () => {
    const rig = createGuardRig("abc", { cursor: 0 })
    await rig.press("xxu2u")
    expect(rig.messages).toEqual([])
  })

  it("does not take u as undo in visual mode or as an argument", async () => {
    const rig = createGuardRig("abc", { cursor: 0 })
    await rig.press("vu<Esc>fu")
    expect(rig.messages).toEqual([])
  })
})

describe("recording notice", () => {
  it("stays in normal and insert mode until q ends the recording", async () => {
    const rig = createGuardRig("a\nb", { cursor: 0 })
    await rig.press("qa")
    expect(rig.notices.at(-1)).toBe("recording @a")
    await rig.press("I- ")
    expect(rig.notices.at(-1)).toBe("recording @a")
    await rig.press("<Esc>jq")
    expect(rig.notices.at(-1)).toBe("")
    expect(rig.messages).toEqual([])
    await rig.press("@a")
    expect(rig.host.snapshot().text).toBe("- a\n- b")
  })

  it("goes away when the engine resets", async () => {
    const rig = createGuardRig("a", { cursor: 0 })
    await rig.press("qa")
    rig.guard.reset()
    expect(rig.notices.at(-1)).toBe("")
  })
})
