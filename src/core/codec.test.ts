import { describe, expect, it } from "vitest"
import { Codec, graphemes } from "./codec"

describe("Codec", () => {
  it("encodes every multi-code-unit grapheme as one unit and round-trips", () => {
    const codec = new Codec()
    const text = "a👨‍👩‍👧é🇪🇸z"
    const encoded = codec.encode(text)
    expect(encoded).toHaveLength(5)
    expect(encoded[0]).toBe("a")
    expect(codec.decode(encoded)).toBe(text)
  })

  it("keeps tokens stable across calls", () => {
    const codec = new Codec()
    expect(codec.encode("😀")).toBe(codec.encode("😀"))
  })

  it("escapes text that already uses private-use characters", () => {
    const codec = new Codec()
    const text = "x"
    expect(codec.decode(codec.encode(text))).toBe(text)
    expect(codec.encode("😀")).not.toBe(codec.encode(""))
  })

  it("gives a pill a stable unit that decodes to its label", () => {
    const codec = new Codec()
    const pill = {}
    const token = codec.pill(pill, "@file")
    expect(codec.pill(pill, "@file")).toBe(token)
    expect(codec.pill({}, "@file")).not.toBe(token)
    expect(codec.decode(`a${token}`)).toBe("a@file")
  })

  it("splits graphemes", () => {
    expect(graphemes("é👍🏽")).toHaveLength(2)
  })
})
