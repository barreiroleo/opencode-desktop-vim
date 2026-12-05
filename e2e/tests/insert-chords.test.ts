import { describe, expect, test } from "vitest"
import { composer } from "../support/harness.ts"
import { mode, modeText, press, setText, text, type } from "../support/page.ts"

describe("insert-mode chords", () => {
  const page = composer()

  test("Ctrl-W deletes a word and Ctrl-U the line before the caret", async () => {
    await setText(page(), "foo bar baz")
    await press(page(), "Control+w")
    expect(await text(page())).toBe("foo bar ")
    await press(page(), "Control+u")
    expect(await text(page())).toBe("")
  })

  test("Ctrl-H deletes a character and Ctrl-A does nothing", async () => {
    await setText(page(), "foo bar")
    await press(page(), "Control+h")
    expect(await text(page())).toBe("foo ba")
    await press(page(), "Control+a")
    expect([await text(page()), await mode(page())]).toEqual(["foo ba", "insert"])
  })

  test("Ctrl-R {register} puts a register", async () => {
    await setText(page(), "foo bar")
    await press(page(), "Escape")
    await type(page(), '"ayiw$a')
    await press(page(), "Control+r")
    await type(page(), "a")
    await expect.poll(() => text(page())).toBe("foo barbar")
  })

  test("Ctrl-O runs one normal command and goes back to insert", async () => {
    await setText(page(), "foo bar")
    await press(page(), "Control+o")
    expect(await modeText(page())).toBe("-- (insert) --")
    await type(page(), "0")
    await type(page(), "X")
    expect(await text(page())).toBe("Xfoo bar")
  })

  test("Ctrl-T indents and Ctrl-D dedents", async () => {
    await setText(page(), "foo")
    await press(page(), "Control+t")
    expect(await text(page())).toBe("  foo")
    await press(page(), "Control+d")
    expect(await text(page())).toBe("foo")
  })

  test("Ctrl-J inserts a line break", async () => {
    await setText(page(), "a")
    await press(page(), "Control+j")
    await type(page(), "b")
    expect(await text(page())).toBe("a\nb")
  })
})
