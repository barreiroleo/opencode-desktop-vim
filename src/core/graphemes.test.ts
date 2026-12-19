import { describe, expect, it } from "vitest"
import { graphemes } from "./graphemes"

describe("graphemes", () => {
  it.each([
    ["", []],
    ["abc", ["a", "b", "c"]],
    ["a😀b", ["a", "😀", "b"]],
    ["e\u0301x", ["e\u0301", "x"]],
    ["❤️!", ["❤️", "!"]],
    ["👍🏽a", ["👍🏽", "a"]],
    ["👨‍👩‍👧‍👦z", ["👨‍👩‍👧‍👦", "z"]],
    ["🇪🇸🇫🇷", ["🇪🇸", "🇫🇷"]],
    ["🇪🇸🇫", ["🇪🇸", "🇫"]],
    ["a\r\nb", ["a", "\r\n", "b"]],
    ["\u200da", ["\u200d", "a"]],
    ["\ud83d", ["\ud83d"]],
  ])("splits %j", (text, expected) => {
    expect(graphemes(text)).toEqual(expected)
  })

  it("agrees with Intl.Segmenter on typical composer text", () => {
    // Psychoscript has no Intl, so only Node compares.
    if (typeof Intl === "undefined") return
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" })
    const samples = ["hola mundo ñandú", "né\u0301e 🎉 ok", "👩‍💻 y 🏳️‍🌈 y 🇦🇷🇨🇱", "tab\tline\r\nnext", "日本語のテキスト"]
    for (const text of samples) {
      expect(graphemes(text)).toEqual(Array.from(segmenter.segment(text), (part) => part.segment))
    }
  })

  it("always reassembles the input", () => {
    const text = "x👨‍👩‍👧🇪🇸e\u0301\r\n\ud83d"
    expect(graphemes(text).join("")).toBe(text)
  })
})
