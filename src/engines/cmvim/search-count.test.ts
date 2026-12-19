import { describe, expect, it } from "vitest"
import { Pos } from "./pos"
import { searchMessage, searchSpot } from "./search-count"

const lines = ["a foo b", "foo c"]

describe("searchSpot", () => {
  it("counts the matches and tells which one the caret is on", () => {
    expect(searchSpot(lines, /foo/, new Pos(0, 0), new Pos(1, 0), true)).toEqual({ wrapped: false, current: 2, total: 2 })
  })

  it("wraps when a search does not move in its direction", () => {
    expect(searchSpot(lines, /foo/, new Pos(1, 0), new Pos(0, 2), true).wrapped).toBe(true)
    expect(searchSpot(lines, /foo/, new Pos(0, 2), new Pos(1, 0), false).wrapped).toBe(true)
  })

  it("caps the shown count at 999", () => {
    const spot = { wrapped: false, current: 1500, total: 2000 }
    expect(searchMessage("/", "a", spot)).toBe("/a [>999/>999]")
  })
})
