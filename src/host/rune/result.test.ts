import { describe, expect, it } from "vitest"
import { PASS, type KeyResult } from "../../core/key-result"
import { toRuneResult } from "./result"

const enter = { key: "Enter", ctrl: false, alt: false, meta: false, shift: false }
const edit: KeyResult = { consume: true, ops: [{ kind: "replace", start: 0, stop: 1, text: "" }], selection: { anchor: 0, focus: 0 }, reveal: true }

describe("toRuneResult", () => {
  it("passes a pass", () => expect(toRuneResult(PASS, enter)).toBe(false))

  it("maps ops, selection and reveal", () => expect(toRuneResult(edit, enter)).toEqual(edit))

  it("lets Enter through when it only asks to submit", () => {
    expect(toRuneResult({ consume: true, ops: [], action: "submit" }, enter)).toBe(false)
  })

  it("sends a submit from any other key, such as ZZ, as an action", () => {
    const z = { ...enter, key: "Z" }
    expect(toRuneResult({ consume: true, ops: [], action: "submit" }, z)).toEqual({ consume: true, ops: [], action: "submit" })
  })

  it("sends history and popover actions, and keeps the edits next to a submit", () => {
    const j = { ...enter, key: "j" }
    expect(toRuneResult({ consume: true, ops: [], action: "historyNext" }, j)).toEqual({ consume: true, ops: [], action: "historyNext" })
    expect(toRuneResult({ consume: true, ops: [], action: "suggestPrev" }, j)).toEqual({ consume: true, ops: [], action: "suggestPrev" })
    expect(toRuneResult({ ...edit, action: "submit" }, enter)).toEqual({ ...edit, action: "submit" })
  })
})

describe("toRuneResult decor", () => {
  it("sends the decorations of a consumed key", () => {
    const decor = { block: true, ranges: [{ start: 0, end: 2, kind: "visual" as const }] }
    expect(toRuneResult({ consume: true, ops: [], decor }, { ...enter, key: "l" })).toEqual({ consume: true, ops: [], decor })
    expect(toRuneResult({ consume: true, ops: [], decor: {} }, { ...enter, key: "l" })).toEqual({ consume: true, ops: [], decor: {} })
  })

  it("leaves the field out when the key has none", () => {
    expect(toRuneResult({ consume: true, ops: [] }, { ...enter, key: "l" })).not.toHaveProperty("decor")
  })
})
