import { describe, expect, it } from "vitest"
import { createGuardRig } from "./guard-rig"

const select = (rig: ReturnType<typeof createGuardRig>, anchor: number, head: number) =>
  rig.guard.select({ anchor, head }, rig.host)

describe("mouse selection", () => {
  it("becomes a visual selection that includes the last selected unit", () => {
    const rig = createGuardRig("foo bar baz", { cursor: 0 })
    select(rig, 4, 7)
    expect(rig.guard.mode()).toBe("visual")
    expect(rig.host.snapshot().cursor).toBe(6)
    expect(rig.overlay.highlights.at(-1)).toEqual(["visual", 4, 7])
  })

  it("keeps the caret at the start for a backward selection", () => {
    const rig = createGuardRig("foo bar baz", { cursor: 10 })
    select(rig, 7, 4)
    expect(rig.host.snapshot().cursor).toBe(4)
    expect(rig.overlay.highlights.at(-1)).toEqual(["visual", 4, 7])
  })

  it("collapses the native selection and lets visual commands act on it", async () => {
    const rig = createGuardRig("foo bar baz", { cursor: 0 })
    select(rig, 4, 7)
    await rig.press("d")
    expect(rig.host.real).toBe("foo  baz")
    expect(rig.guard.mode()).toBe("normal")
  })

  it("does not include the line break a triple click selects", () => {
    const rig = createGuardRig("foo\nbar", { cursor: 0 })
    select(rig, 0, 4)
    expect(rig.overlay.highlights.at(-1)).toEqual(["visual", 0, 3])
  })

  it("replaces an earlier visual selection and drops pending keys", async () => {
    const rig = createGuardRig("foo bar baz", { cursor: 0 })
    await rig.press("vll")
    select(rig, 8, 11)
    expect(rig.overlay.highlights.at(-1)).toEqual(["visual", 8, 11])
    await rig.press("<Esc>")
    expect(rig.guard.mode()).toBe("normal")
    await rig.press("2")
    select(rig, 0, 3)
    expect(rig.guard.mode()).toBe("visual")
    expect(rig.guard.pending()).toBe(false)
  })
})
