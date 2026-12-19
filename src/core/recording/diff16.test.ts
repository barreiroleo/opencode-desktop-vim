import { describe, expect, it } from "vitest"
import { diff16 } from "./diff16"

describe("diff16", () => {
  it("is undefined for equal texts", () => expect(diff16("abc", "abc")).toBeUndefined())

  it("finds the smallest replacement", () => expect(diff16("abcde", "abXde")).toEqual({ start: 2, stop: 3, text: "X" }))

  it("handles pure insertions and deletions", () => {
    expect(diff16("ab", "aXb")).toEqual({ start: 1, stop: 1, text: "X" })
    expect(diff16("aXb", "ab")).toEqual({ start: 1, stop: 2, text: "" })
  })

  it("never cuts a surrogate pair", () => {
    // 😀 is D83D DE00, 😁 is D83D DE01: they share the high surrogate.
    expect(diff16("a😀b", "a😁b")).toEqual({ start: 1, stop: 3, text: "😁" })
    // Same low surrogate (DE00 vs DE00 with other high): 😀 and 😀 differ in the high unit only.
    expect(diff16("a\u{1F600}", "a\u{1F000}")).toEqual({ start: 1, stop: 3, text: "\u{1F000}" })
  })
})
