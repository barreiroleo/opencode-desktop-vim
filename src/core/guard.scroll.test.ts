import { describe, expect, it } from "vitest"
import { createGuardRig } from "./guard-rig"
import { moveLines, pageMove } from "./page-scroll"

const lines = (count: number) => Array.from({ length: count }, (_, i) => `line${i}`).join("\n")

describe("page motions", () => {
  it("moves half a page for Ctrl-D/U and a page less two lines for Ctrl-F/B", () => {
    expect(pageMove("d", 10)).toEqual({ lines: 5 })
    expect(pageMove("u", 10)).toEqual({ lines: -5 })
    expect(pageMove("f", 10)).toEqual({ lines: 8 })
    expect(pageMove("b", 10)).toEqual({ lines: -8 })
    expect(pageMove("d", 1)).toEqual({ lines: 1 })
    expect(pageMove("e", 10)).toBe("none")
  })

  it("keeps the column and stops at the first and last line", () => {
    const text = "abcdef\nab\nabcdef"
    expect(moveLines(text, 4, 1)).toBe(9)
    expect(moveLines(text, 4, 2)).toBe(14)
    expect(moveLines(text, 4, 9)).toBe(14)
    expect(moveLines(text, 12, -9)).toBe(2)
  })
})

describe("scroll chords", () => {
  it("Ctrl-D and Ctrl-U move the caret by half the visible lines", async () => {
    const rig = createGuardRig(lines(30), { cursor: 0 })
    rig.host.visible = 8
    await rig.press("<C-d>")
    expect(rig.host.snapshot().cursor).toBe(6 * 4)
    await rig.press("<C-u>")
    expect(rig.host.snapshot().cursor).toBe(0)
  })

  it("Ctrl-F and Ctrl-B move a page", async () => {
    const rig = createGuardRig(lines(30), { cursor: 0 })
    rig.host.visible = 8
    await rig.press("<C-f>")
    expect(rig.host.snapshot().cursor).toBe(6 * 6)
    await rig.press("<C-b>")
    expect(rig.host.snapshot().cursor).toBe(0)
  })

  it("never reaches the app, in any mode, with Ctrl-E and Ctrl-Y as no-ops", async () => {
    const rig = createGuardRig(lines(3), { cursor: 0 })
    await rig.press("<C-d><C-u><C-f><C-b><C-e><C-y>v<C-d><C-e>")
    expect(rig.passed).toEqual([])
    expect(rig.engine.mode()).toBe("visual")
  })

  it("extends the selection in visual mode", async () => {
    const rig = createGuardRig(lines(10), { cursor: 0 })
    rig.host.visible = 4
    await rig.press("v<C-d>")
    expect(rig.engine.mode()).toBe("visual")
    expect(rig.overlay.highlights.at(-1)).toEqual(["visual", 0, 2 * 6 + 1])
  })

  it("drops a pending operator instead of deleting", async () => {
    const rig = createGuardRig("ab\ncd\nef", { cursor: 0 })
    await rig.press("d<C-d>x")
    expect(rig.host.real).toBe("ab\ncd\nf")
  })
})
