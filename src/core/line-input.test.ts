import { describe, expect, it } from "vitest"
import { LineInput } from "./line-input"
import { parseKeys } from "../testing/fakes"

function typed(sequence: string, start = "") {
  const input = new LineInput()
  input.set(start)
  const results = parseKeys(sequence).map((key) => input.apply(key))
  return { input, results }
}

describe("LineInput", () => {
  it("types at the caret and moves it with the arrows, Home and End", () => {
    expect(typed("ab<Left>X").input).toMatchObject({ value: "aXb", cursor: 2 })
    expect(typed("<Home>X", "ab").input).toMatchObject({ value: "Xab", cursor: 1 })
    expect(typed("<Home><End>", "ab").input.cursor).toBe(2)
    expect(typed("<Left><Left><Left>", "ab").input.cursor).toBe(0)
  })

  it("deletes with Backspace, Ctrl-H and Delete", () => {
    expect(typed("<BS><C-h>", "abc").input.value).toBe("a")
    expect(typed("<Home><Delete>", "abc").input.value).toBe("bc")
  })

  it("reports Backspace on an empty line so the caller can close it", () => {
    expect(typed("<BS>").results).toEqual(["empty"])
    expect(typed("<Home><BS>", "a").results.at(-1)).toBe("none")
  })

  it("clears before the caret with Ctrl-U", () => {
    expect(typed("<Left><C-u>", "s/foo").input).toMatchObject({ value: "o", cursor: 0 })
  })

  it("deletes the word before the caret with Ctrl-W", () => {
    expect(typed("<C-w>", "s/foo bar").input.value).toBe("s/foo ")
    expect(typed("<C-w>", "s/foo  ").input.value).toBe("s/")
    expect(typed("<C-w><C-w>", "s/foo  ").input.value).toBe("s")
    expect(typed("<C-w>", "foo").input.value).toBe("")
  })

  it("moves and deletes whole graphemes, never half an emoji", () => {
    const family = "👨‍👩‍👧"
    expect(typed("<BS>", "a😀").input.value).toBe("a")
    expect(typed("<BS>", `a${family}`).input.value).toBe("a")
    expect(typed("<Left><Left><Delete>", "a😀b").input.value).toBe("ab")
    expect(typed("<Left><Left>", "😀b").input).toMatchObject({ cursor: 0 })
    expect(typed("<Left><Right><Right>", "e\u0301x").input.cursor).toBe(3)
    expect(typed("<C-w>", "ab 😀😀").input.value).toBe("ab ")
    expect(typed("😀").input).toMatchObject({ value: "😀", cursor: 2 })
  })

  it("ignores Alt, Meta and named keys it does not know", () => {
    expect(typed("<F5><Tab>", "a").input.value).toBe("a")
  })
})
