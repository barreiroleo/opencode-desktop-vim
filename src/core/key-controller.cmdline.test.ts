import { describe, expect, it } from "vitest"
import { createControllerRig } from "../testing/controller-rig"

const rig = (text: string, cursor = 0) => createControllerRig(text, { cursor, guarded: true })

describe("KeyController command line", () => {
  it("takes every key, so none passes to the composer", async () => {
    const r = rig("abc")
    await r.press(":s/a<Left><Left><Home><End><BS><Tab><Down><Up>")
    expect(r.passed).toEqual([])
    expect(r.host.real).toBe("abc")
  })

  it("edits the line with the arrow keys", async () => {
    const r = rig("abc")
    await r.press(":s/b/X<Left><Left><Left><Delete>")
    expect(r.engine.commandLine?.()).toEqual({ prefix: ":", value: "s//X", cursor: 2 })
  })

  it("executes with Enter and cancels with Esc, both consumed", async () => {
    const r = rig("foo foo")
    await r.press(":s/foo/bar/<CR>")
    expect(r.host.real).toBe("bar foo")
    await r.press(":s/zzz<Esc>")
    expect(r.engine.commandLine?.()).toBeUndefined()
    expect(r.passed).toEqual([])
    expect(r.host.real).toBe("bar foo")
  })

  it("runs ranged and global substitutions, deletes and :noh as edits", async () => {
    const r = rig("a\na a\nc")
    await r.press(":%s/a/b/g<CR>")
    expect(r.host.real).toBe("b\nb b\nc")
    await r.press(":2d<CR>")
    expect(r.host.real).toBe("b\nc")
    await r.press(":noh<CR>")
    expect(r.passed).toEqual([])
  })

  it("moves the selection with a search and tells when nothing matched", async () => {
    const messages: string[] = []
    const r = createControllerRig("one foo two foo", { guarded: true, onMessage: (m) => messages.push(m) })
    await r.press("/foo<CR>x")
    expect(r.host.real).toBe("one oo two foo")
    await r.press("nx")
    expect(r.host.real).toBe("one oo two oo")
    await r.press("/zzz<CR>")
    expect(messages.some((m) => m.includes("Pattern not found"))).toBe(true)
  })
})
