import { describe, expect, it } from "vitest"
import { applyDeferred } from "./deferred"

function fake(text: string) {
  const state = { text, selection: undefined as [number, number] | undefined }
  return {
    state,
    Text: () => state.text,
    SetText: (next: string) => void (state.text = next),
    SetSelection: (a: number, f: number) => ((state.selection = [a, f]), true),
  }
}

describe("applyDeferred", () => {
  it("applies the replaces in order and sets the caret", () => {
    const composer = fake("abc")
    applyDeferred(composer, {
      consume: true,
      ops: [
        { kind: "replace", start: 3, stop: 3, text: "d" },
        { kind: "replace", start: 0, stop: 1, text: "" },
      ],
      selection: { anchor: 2, focus: 2 },
    })
    expect(composer.state).toEqual({ text: "bcd", selection: [2, 2] })
  })
})
