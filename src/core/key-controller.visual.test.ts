import { describe, expect, it } from "vitest"
import { createControllerRig } from "../testing/controller-rig"

/** What the host paints: the anchor and the caret end of its selection. */
const painted = (rig: ReturnType<typeof createControllerRig>) => ({ anchor: rig.host.anchor ?? rig.host.caret, focus: rig.host.caret })

describe("KeyController visual selection", () => {
  it("paints v and its motions as a native selection that includes the character under the caret", async () => {
    const rig = createControllerRig("hello world")
    await rig.press("v")
    expect(painted(rig)).toEqual({ anchor: 0, focus: 1 })
    await rig.press("ll")
    expect(painted(rig)).toEqual({ anchor: 0, focus: 3 })
    await rig.press("w")
    expect(painted(rig)).toEqual({ anchor: 0, focus: 7 })
  })

  it("paints a backward selection with the caret at the focus end", async () => {
    const rig = createControllerRig("hello world", { cursor: 5 })
    await rig.press("vh")
    expect(painted(rig)).toEqual({ anchor: 6, focus: 4 })
    await rig.press("h")
    expect(painted(rig)).toEqual({ anchor: 6, focus: 3 })
    await rig.press("d")
    expect(rig.host.real).toBe("helworld")
  })

  it("paints V as whole lines, forward and backward", async () => {
    const rig = createControllerRig("one\ntwo\nthree", { cursor: 5 })
    await rig.press("V")
    expect(painted(rig)).toEqual({ anchor: 4, focus: 7 })
    await rig.press("j")
    expect(painted(rig)).toEqual({ anchor: 4, focus: 13 })
    await rig.press("kk")
    expect(painted(rig)).toEqual({ anchor: 7, focus: 0 })
  })

  it("collapses the selection when visual mode ends, and has none in visual block", async () => {
    const rig = createControllerRig("hello world")
    await rig.press("vl<Esc>")
    expect(rig.host.anchor).toBeUndefined()
    await rig.press("<C-v>l")
    expect(rig.host.anchor).toBeUndefined()
  })

  it("keeps working on a selection it painted: the next key is not taken for a mouse selection", async () => {
    const rig = createControllerRig("one\ntwo\nthree")
    await rig.press("Vjj")
    expect(painted(rig)).toEqual({ anchor: 0, focus: 13 })
    await rig.press("d")
    expect(rig.host.real).toBe("")
  })

  it("keeps the painted selection through the arrow keys, which the engine maps to motions", async () => {
    const rig = createControllerRig("abcdef")
    await rig.press("vl")
    await rig.press("<Left>")
    expect(painted(rig)).toEqual({ anchor: 0, focus: 1 })
    await rig.press("y")
    expect(rig.host.anchor).toBeUndefined()
    expect(rig.clipboard.value).toBe("a")
  })

  it("still takes a selection the user made as a visual selection", async () => {
    const rig = createControllerRig("abcdef", { cursor: 4, guarded: true })
    rig.host.anchor = 1
    await rig.press("d")
    expect(rig.host.real).toBe("aef")
  })

  it("takes a selection the user made while a painted one was on", async () => {
    const rig = createControllerRig("abcdef", { guarded: true })
    await rig.press("vl")
    rig.host.anchor = 5
    rig.host.caret = 3
    await rig.press("d")
    expect(rig.host.real).toBe("abcf")
  })
})
