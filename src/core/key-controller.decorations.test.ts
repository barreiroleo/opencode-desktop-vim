import { describe, expect, it } from "vitest"
import { createControllerRig } from "../testing/controller-rig"

const rigFor = (text: string, options: { cursor?: number; yankFlash?: boolean; mode?: "normal" | "insert" } = {}) =>
  createControllerRig(text, { guarded: true, cursor: options.cursor, mode: options.mode, decorations: { yankFlash: options.yankFlash ?? true } })

describe("KeyController decorations", () => {
  it("asks for the block caret in normal mode and drops it in insert mode", async () => {
    const rig = rigFor("abc")
    await rig.press("l")
    expect(rig.decor.shown).toEqual({ block: true })
    await rig.press("i")
    expect(rig.decor.shown).toEqual({})
  })

  it("leaves a result without decor when the host already shows it", async () => {
    const rig = rigFor("abc")
    await rig.press("l")
    const result = rig.controller.onKey({ key: "l", ctrl: false, alt: false, meta: false, shift: false }, rig.host.view())
    expect(result.decor).toBeUndefined()
  })

  it("keeps v and V native, with the block caret off", async () => {
    const rig = rigFor("abc\ndef")
    await rig.press("v")
    expect(rig.decor.shown).toEqual({})
    await rig.press("<Esc>V")
    expect(rig.decor.shown).toEqual({})
  })

  it("paints a visual block as one range per line next to the block caret", async () => {
    const rig = rigFor("abcd\nefgh\nijkl")
    await rig.press("<C-v>lj")
    expect(rig.decor.shown).toEqual({
      block: true,
      ranges: [
        { start: 0, end: 2, kind: "visual" },
        { start: 5, end: 7, kind: "visual" },
      ],
    })
    await rig.press("<Esc>")
    expect(rig.decor.shown).toEqual({ block: true })
  })

  it("follows a visual block edit and ends with the text edited", async () => {
    const rig = rigFor("abcd\nefgh\nijkl")
    await rig.press("<C-v>ljd")
    expect(rig.host.real).toBe("cd\ngh\nijkl")
    expect(rig.decor.shown).toEqual({ block: true })
  })

  it("flashes a yank for a moment and then keeps the block caret", async () => {
    const rig = rigFor("hello world")
    await rig.press("yw")
    expect(rig.decor.shown).toEqual({ block: true, ranges: [{ start: 0, end: 6, kind: "yank" }] })
    expect(rig.decor.pending()).toBe(true)
    rig.decor.fire()
    expect(rig.decor.shown).toEqual({ block: true })
  })

  it("flashes the lines of a block yank", async () => {
    const rig = rigFor("abcd\nefgh")
    await rig.press("<C-v>ljy")
    expect(rig.decor.shown.ranges).toEqual([
      { start: 0, end: 2, kind: "yank" },
      { start: 5, end: 7, kind: "yank" },
    ])
  })

  it("does not let a flash end clear a newer paint", async () => {
    const rig = rigFor("hello world")
    await rig.press("yw")
    await rig.press("i")
    expect(rig.decor.pending()).toBe(false)
    rig.decor.fire()
    expect(rig.decor.shown).toEqual({})
    expect(rig.decor.pushed).toEqual([])
  })

  it("does not flash with yankFlash off", async () => {
    const rig = rigFor("hello world", { yankFlash: false })
    await rig.press("yw")
    expect(rig.decor.shown).toEqual({ block: true })
    expect(rig.decor.pending()).toBe(false)
  })

  it("clears on blur, reset and disable, and brings the block caret back on focus", async () => {
    const rig = rigFor("abc")
    await rig.press("l")
    rig.controller.blur()
    expect(rig.decor.shown).toEqual({})
    rig.controller.gainFocus()
    expect(rig.decor.shown).toEqual({ block: true })
    rig.controller.reset()
    expect(rig.decor.shown).toEqual({})
    rig.controller.gainFocus()
    rig.controller.disable()
    expect(rig.decor.shown).toEqual({})
    rig.controller.gainFocus()
    expect(rig.decor.shown).toEqual({})
  })

  it("cancels a pending flash on blur", async () => {
    const rig = rigFor("hello world")
    await rig.press("yw")
    rig.controller.blur()
    expect(rig.decor.pending()).toBe(false)
    expect(rig.decor.shown).toEqual({})
  })

  it("sends nothing on a host without decorations", async () => {
    const rig = createControllerRig("abc", { guarded: true })
    const result = rig.controller.onKey({ key: "l", ctrl: false, alt: false, meta: false, shift: false }, rig.host.view())
    expect(result.decor).toBeUndefined()
  })
})
