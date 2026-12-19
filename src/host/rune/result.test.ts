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

  it("swallows an action that has no way in, and keeps its edits", () => {
    const j = { ...enter, key: "j" }
    expect(toRuneResult({ consume: true, ops: [], action: "historyNext" }, j)).toEqual({ consume: true, ops: [] })
    expect(toRuneResult({ ...edit, action: "submit" }, enter)).toEqual(edit)
  })
})
