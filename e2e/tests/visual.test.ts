import { describe, expect, test } from "vitest"
import { composer } from "../support/harness.ts"
import { caret, charPoint, highlights, modeText, normalAt, press, screenshot, setText, text, type } from "../support/page.ts"

describe("visual modes", () => {
  const page = composer()

  test("v selects characters and d deletes them", async () => {
    await normalAt(page(), "foo bar baz")
    await type(page(), "vll")
    expect(await modeText(page())).toBe("-- VISUAL --")
    expect(await highlights(page())).toContain("vim-visual")
    await screenshot(page(), "visual")
    await type(page(), "d")
    expect(await text(page())).toBe(" bar baz")
  })

  test("V selects lines", async () => {
    await normalAt(page(), "one\ntwo\nthree", "gg0")
    await type(page(), "Vj")
    expect(await modeText(page())).toBe("-- VISUAL LINE --")
    await type(page(), "d")
    expect(await text(page())).toBe("three")
  })

  test("Ctrl-V selects a block and c changes every line of it", async () => {
    await normalAt(page(), "abc\ndef\nghi", "gg0")
    await press(page(), "Control+v")
    await type(page(), "jl")
    expect(await modeText(page())).toBe("-- VISUAL BLOCK --")
    await type(page(), "cX")
    await press(page(), "Escape")
    expect(await text(page())).toBe("Xc\nXf\nghi")
  })

  test("Esc leaves visual mode", async () => {
    await normalAt(page(), "foo bar")
    await type(page(), "vl")
    await press(page(), "Escape")
    expect(await modeText(page())).toBe("-- NORMAL --")
  })

  test("a double click selects the word visually", async () => {
    await normalAt(page(), "foo bar baz")
    const { x, y } = await charPoint(page(), 5)
    await page().mouse.dblclick(x, y)
    await expect.poll(() => modeText(page())).toBe("-- VISUAL --")
    await type(page(), "d")
    expect((await text(page()))!.replace(/ +/g, " ")).toBe("foo baz")
  })

  test("a mouse drag selects visually", async () => {
    await normalAt(page(), "foo bar baz")
    const from = await charPoint(page(), 4)
    const to = await charPoint(page(), 8)
    await page().mouse.move(from.x - 3, from.y)
    await page().mouse.down()
    await page().mouse.move(to.x, to.y, { steps: 6 })
    await page().mouse.up()
    await expect.poll(() => modeText(page())).toBe("-- VISUAL --")
    expect(await highlights(page())).toContain("vim-visual")
  })

  test("Ctrl-D in visual mode extends the selection", async () => {
    await normalAt(page(), Array.from({ length: 40 }, (_, i) => `line ${i}`).join("\n"), "gg0")
    await type(page(), "v")
    await press(page(), "Control+d")
    expect(await caret(page())).toBeGreaterThan(0)
    expect(await modeText(page())).toBe("-- VISUAL --")
    await press(page(), "Escape")
  })
})
