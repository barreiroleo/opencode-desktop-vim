import { describe, expect, it } from "vitest"
import { cmvimFactory } from "../testing/rig"
import { FakeClipboard, FakeOverlay, parseKeys } from "../testing/fakes"
import { KeyController } from "./key-controller"
import type { HostView, KeyResult, ViewPill } from "./key-result"

const TEXT = "hi @opencode there"
const PILL: ViewPill = { start: 3, stop: 12, id: "skill:opencode" }

/** Types keys into a composer whose text has one mention pill, the way the host answers them: ops on real offsets. */
function rig(caret: number) {
  const controller = new KeyController({ engine: cmvimFactory({ clipboard: new FakeClipboard(), overlay: new FakeOverlay(), defaultMode: "normal" }) })
  const state = { text: TEXT, caret, pills: [PILL] as ViewPill[] }
  const view = (): HostView => ({ text: state.text, selection: { anchor: state.caret, focus: state.caret }, pills: state.pills, undoDepth: 0, popoverOpen: false, composing: false })
  const apply = (result: KeyResult) => {
    for (const op of result.ops) {
      if (op.kind !== "replace") continue
      // The host grows a range that cuts a pill to cover it, and drops the pills inside the range.
      state.text = state.text.slice(0, op.start) + op.text + state.text.slice(op.stop)
      state.pills = state.pills.filter((pill) => pill.stop <= op.start || pill.start >= op.stop)
    }
    if (result.selection) state.caret = result.selection.focus
  }
  const press = (keys: string) => parseKeys(keys).forEach((key) => apply(controller.onKey(key, view())))
  return { state, press }
}

describe("a mention pill is one unit", () => {
  it("x over the pill removes all of it", () => {
    const { state, press } = rig(3)
    press("x")
    expect(state.text).toBe("hi  there")
    expect(state.pills).toEqual([])
  })

  it("dw over the pill removes it and the space after it", () => {
    const { state, press } = rig(3)
    press("dw")
    expect(state.text).toBe("hi there")
  })

  it("a caret inside the pill's label counts as on the pill", () => {
    const { state, press } = rig(6)
    press("x")
    expect(state.text).toBe("hi  there")
  })

  it("w and 3l step over the pill instead of through its label", () => {
    for (const keys of ["wx", "3lx"]) {
      const { state, press } = rig(0)
      press(keys)
      expect(state.text, keys).toBe("hi  there")
    }
  })

  it("x before the pill leaves it in place", () => {
    const { state, press } = rig(0)
    press("x")
    expect(state.text).toBe("i @opencode there")
  })
})
