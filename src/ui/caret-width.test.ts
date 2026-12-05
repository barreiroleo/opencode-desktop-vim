import { describe, expect, it } from "vitest"
import { blockWidth, characterWidth } from "./caret-width"

describe("block caret width", () => {
  it("widens thin glyphs to one character and keeps wide ones", () => {
    expect(blockWidth(3, 8)).toBe(8)
    expect(blockWidth(0, 8)).toBe(8)
    expect(blockWidth(12, 8)).toBe(12)
  })

  it("falls back to 0.6em without a canvas to measure with", () => {
    expect(characterWidth({ font: "", fontSize: "20px" }, document)).toBeCloseTo(12)
    expect(characterWidth({ font: "14px serif", fontSize: "" }, document)).toBeGreaterThan(0)
  })
})
