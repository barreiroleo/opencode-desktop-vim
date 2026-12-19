import { describe, expect, it, vi } from "vitest"
import { applyDeferred } from "./deferred"

describe("applyDeferred", () => {
  it("hands the ops and the caret to the host in one call", () => {
    const ReplaceRanges = vi.fn(() => true)
    const ops = [
      { kind: "replace" as const, start: 3, stop: 3, text: "d" },
      { kind: "replace" as const, start: 0, stop: 1, text: "" },
    ]
    applyDeferred({ ReplaceRanges }, { consume: true, ops, selection: { anchor: 2, focus: 2 } })
    expect(ReplaceRanges.mock.calls).toEqual([[ops, { anchor: 2, focus: 2 }]])
  })

  it("does nothing for a result without edits", () => {
    const ReplaceRanges = vi.fn(() => true)
    applyDeferred({ ReplaceRanges }, { consume: true, ops: [] })
    expect(ReplaceRanges).not.toHaveBeenCalled()
  })
})
