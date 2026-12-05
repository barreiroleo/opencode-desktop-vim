import { describe, expect, test } from "vitest"
import type { Page } from "playwright-core"
import { composer } from "../support/harness.ts"
import { caret, normalAt, press, settle, text, type } from "../support/page.ts"

const SCROLLER = '[data-component="composer-scroll"]'
const LONG = Array.from({ length: 40 }, (_, i) => `line ${i}`).join("\n")

/** The block caret against the composer's scrolling box, and how far that box is scrolled. */
const view = (page: Page) =>
  page.evaluate((sel) => {
    const scroller = document.querySelector<HTMLElement>(sel)!
    const caret = document.querySelector<HTMLElement>(".vim-caret")!
    const bounds = scroller.getBoundingClientRect()
    const box = caret.getBoundingClientRect()
    const inside = !caret.hidden && box.top >= bounds.top - 1 && box.bottom <= bounds.bottom + 1
    return { inside, hidden: caret.hidden, scrollTop: scroller.scrollTop }
  }, SCROLLER)

/** The line of the caret. */
const caretLine = async (page: Page) => LONG.slice(0, await caret(page)).split("\n").length - 1

/** Scrolled to the top, give or take the few pixels a glyph box differs from its line box. */
const atTop = (scrollTop: number) => expect(scrollTop).toBeLessThan(5)

describe("long prompts", () => {
  const page = composer()

  test("motions scroll the caret into view", async () => {
    await normalAt(page(), LONG, "gg0")
    const top = await view(page())
    expect(top.inside).toBe(true)
    atTop(top.scrollTop)
    await type(page(), "G")
    const bottom = await view(page())
    expect(bottom.inside).toBe(true)
    expect(bottom.scrollTop).toBeGreaterThan(0)
    await type(page(), "gg")
    const back = await view(page())
    expect(back.inside).toBe(true)
    atTop(back.scrollTop)
  })

  test("j and k scroll the caret into view line by line", async () => {
    await normalAt(page(), LONG, "gg0")
    for (let i = 0; i < 20; i++) await type(page(), "j")
    expect(await caretLine(page())).toBe(20)
    const down = await view(page())
    expect(down.inside).toBe(true)
    expect(down.scrollTop).toBeGreaterThan(0)
    for (let i = 0; i < 20; i++) await type(page(), "k")
    const up = await view(page())
    expect(up.inside).toBe(true)
    atTop(up.scrollTop)
  })

  test("the caret hides while the wheel scrolls it out of view", async () => {
    await normalAt(page(), LONG, "gg0")
    await page().evaluate((sel) => (document.querySelector<HTMLElement>(sel)!.scrollTop = 10_000), SCROLLER)
    await settle(page())
    await expect.poll(async () => (await view(page())).hidden).toBe(true)
  })

  test("Ctrl-D moves half the visible lines, not half the prompt", async () => {
    await normalAt(page(), LONG, "gg0")
    await press(page(), "Control+d")
    const line = await caretLine(page())
    expect(line).toBeGreaterThan(0)
    expect(line).toBeLessThan(10)
    expect((await view(page())).inside).toBe(true)
    await press(page(), "Control+f", "Control+f", "Control+f")
    expect((await view(page())).inside).toBe(true)
    expect(await text(page())).toBe(LONG)
  })
})
