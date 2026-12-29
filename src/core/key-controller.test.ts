import { describe, expect, it } from "vitest"
import { createControllerRig } from "../testing/controller-rig"
import { parseKeys } from "../testing/fakes"
import { PASS } from "./key-result"

const keyOf = (name: string) => parseKeys(name)[0]!

describe("KeyController", () => {
  it("passes keys while composing and while disabled, without touching the engine", async () => {
    const rig = createControllerRig("abc")
    const composing = { ...rig.host.view(), composing: true }
    expect(rig.controller.onKey(keyOf("x"), composing)).toEqual(PASS)
    rig.controller.disable()
    expect(rig.controller.onKey(keyOf("x"), rig.host.view())).toEqual(PASS)
    rig.controller.enable()
    await rig.press("x")
    expect(rig.host.real).toBe("bc")
  })

  it("lets Esc in normal mode with nothing pending reach the app", () => {
    const rig = createControllerRig("abc")
    expect(rig.controller.onKey(keyOf("<Esc>"), rig.host.view()).consume).toBe(false)
  })

  it("leaves the popover keys to the app, and moves its selection with j and k in normal mode", () => {
    const rig = createControllerRig("abc")
    const view = { ...rig.host.view(), popoverOpen: true }
    expect(rig.controller.onKey(keyOf("<CR>"), view).consume).toBe(false)
    expect(rig.controller.onKey(keyOf("j"), view)).toMatchObject({ consume: true, ops: [] })
    expect(rig.host.real).toBe("abc")
  })

  it("answers an Enter in normal mode with the submit action", () => {
    const rig = createControllerRig("abc")
    expect(rig.controller.onKey(keyOf("<CR>"), rig.host.view())).toMatchObject({ consume: true, action: "submit" })
  })

  it("passes typing in insert mode, and the host's typing is read back by the next key", async () => {
    const rig = createControllerRig("abc")
    await rig.press("Ax")
    expect(rig.host.real).toBe("abcx")
    await rig.press("<Esc>")
    expect(rig.host.real).toBe("abcx")
    expect(rig.host.snapshot().cursor).toBe(3)
  })

  it("reads a caret the user moved on their own", async () => {
    const rig = createControllerRig("abc def")
    await rig.press("l")
    rig.host.caret = 5
    await rig.press("x")
    expect(rig.host.real).toBe("abc df")
  })

  it("undoes a change and what was typed after it with one u", async () => {
    const rig = createControllerRig("one two")
    await rig.press("cwfoo bar<Esc>")
    expect(rig.host.real).toBe("foo bar two")
    expect(rig.host.depth).toBe(2)
    await rig.press("u")
    expect(rig.host.real).toBe("one two")
    await rig.press("<C-r>")
    expect(rig.host.real).toBe("foo bar two")
  })

  it("applies a put that waited for the clipboard as a late edit", async () => {
    const rig = createControllerRig("ab")
    rig.clipboard.value = "X"
    await rig.press("p")
    expect(rig.host.real).toBe("aXb")
    await rig.press("u")
    expect(rig.host.real).toBe("ab")
  })

  it("publishes the mode when it changes", async () => {
    const modes: string[] = []
    const rig = createControllerRig("abc")
    const { KeyController } = await import("./key-controller")
    const controller = new KeyController({ engine: rig.engine, onMode: (mode) => modes.push(mode) })
    controller.onKey(keyOf("i"), rig.host.view())
    controller.onKey(keyOf("<Esc>"), rig.host.view())
    controller.onKey(keyOf("R"), rig.host.view())
    controller.onKey(keyOf("<Esc>"), rig.host.view())
    expect(modes).toEqual(["insert", "normal", "replace", "normal"])
  })
})
