import { describe, expect, test } from "vitest"
import { composer } from "../support/harness.ts"
import { EDITOR, mode, modeText, normalAt, press, text, type } from "../support/page.ts"

describe("modes", () => {
  const page = composer()

  test("starts in insert mode, with the mode text and the stripe", async () => {
    expect(await modeText(page())).toBe("-- INSERT --")
    expect(await page().getAttribute(".vim-stripe", "data-tone")).toBe("insert")
  })

  test("Esc leaves insert for normal and i comes back", async () => {
    await press(page(), "Escape")
    expect([await mode(page()), await modeText(page())]).toEqual(["normal", "-- NORMAL --"])
    expect(await page().getAttribute(".vim-stripe", "data-tone")).toBe("normal")
    await type(page(), "i")
    expect(await mode(page())).toBe("insert")
  })

  test("Ctrl-[ leaves insert like Esc", async () => {
    await press(page(), "Control+[")
    expect(await mode(page())).toBe("normal")
  })

  test("pending keys follow the mode text and Esc clears them", async () => {
    await normalAt(page(), "one two three four")
    await type(page(), "2d")
    expect(await modeText(page())).toBe("-- NORMAL -- 2d")
    await press(page(), "Escape")
    await type(page(), '"a')
    expect(await modeText(page())).toBe('-- NORMAL -- "a')
    await press(page(), "Escape")
    expect(await modeText(page())).toBe("-- NORMAL --")
  })

  test("the block caret is at least one character wide and spellcheck is off outside insert", async () => {
    await normalAt(page(), "iiii i  x")
    const { caret, glyph } = await page().evaluate((sel) => {
      const editor = document.querySelector<HTMLElement>(sel)!
      const context = document.createElement("canvas").getContext("2d")!
      context.font = getComputedStyle(editor).font
      return { caret: document.querySelector(".vim-caret")!.getBoundingClientRect().width, glyph: context.measureText("0").width }
    }, EDITOR)
    expect(caret).toBeGreaterThanOrEqual(glyph - 0.6)
    expect(await page().getAttribute(EDITOR, "spellcheck")).toBe("false")
    await type(page(), "i")
    expect(await page().getAttribute(EDITOR, "spellcheck")).not.toBe("false")
  })
})
