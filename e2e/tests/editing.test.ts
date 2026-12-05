import { describe, expect, test } from "vitest"
import { composer } from "../support/harness.ts"
import { caret, commandLine, normalAt, press, setText, text, type } from "../support/page.ts"

describe("editing and undo", () => {
  const page = composer()

  test("dw, dot, u and Ctrl-R", async () => {
    await normalAt(page(), "foo bar baz qux")
    await type(page(), "dw")
    expect(await text(page())).toBe("bar baz qux")
    await type(page(), ".")
    expect(await text(page())).toBe("baz qux")
    await type(page(), "u")
    expect(await text(page())).toBe("bar baz qux")
    await type(page(), "u")
    expect(await text(page())).toBe("foo bar baz qux")
    await press(page(), "Control+r")
    expect(await text(page())).toBe("bar baz qux")
  })

  test("a change with typed text is one undo step", async () => {
    await normalAt(page(), "foo bar")
    await type(page(), "ciwXY")
    await press(page(), "Escape")
    expect(await text(page())).toBe("XY bar")
    await type(page(), "u")
    expect(await text(page())).toBe("foo bar")
  })

  test("undo puts the caret at the change and redo keeps it there", async () => {
    await normalAt(page(), "foo bar baz")
    await type(page(), "wx$u")
    expect([await text(page()), await caret(page())]).toEqual(["foo bar baz", 4])
    await press(page(), "Control+r")
    expect([await text(page()), await caret(page())]).toEqual(["foo ar baz", 4])
  })

  test("undo of a change on another line goes back to it", async () => {
    await normalAt(page(), "foo bar baz\nsecond", "gg0")
    await type(page(), "wciwXX")
    await press(page(), "Escape")
    await type(page(), "Gu")
    expect([await text(page()), await caret(page())]).toEqual(["foo bar baz\nsecond", 4])
  })

  test("undo and redo report the ends of the history", async () => {
    await setText(page(), "abc")
    await press(page(), "Escape")
    await type(page(), "999u")
    await type(page(), "u")
    expect(await commandLine(page())).toBe("Already at oldest change")
    await expect.poll(() => commandLine(page()), { timeout: 5_000 }).toBeNull()
    await type(page(), "999")
    await press(page(), "Control+r")
    await expect.poll(() => commandLine(page()), { timeout: 5_000 }).toBeNull()
    await press(page(), "Control+r")
    expect(await commandLine(page())).toBe("Already at newest change")
  })
})
