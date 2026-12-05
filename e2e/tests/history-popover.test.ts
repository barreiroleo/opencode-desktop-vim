import { describe, expect, test } from "vitest"
import { composer } from "../support/harness.ts"
import { EDITOR, ensureIdle, mode, press, screenshot, setText, submit, text, type } from "../support/page.ts"
import type { Page } from "playwright-core"

const popover = (page: Page) => page.evaluate(() => !!document.querySelector('[data-component="composer-suggestions"]'))
const mentions = (page: Page) => page.evaluate((sel) => document.querySelectorAll(`${sel} [data-mention]`).length, EDITOR)
const activeSuggestion = (page: Page) =>
  page.evaluate(() => document.querySelector('[data-component="composer-suggestions"] [data-active]')?.getAttribute("data-suggestion-id") ?? null)

/** Opens the suggestions with `@gen`, which matches the general agent in any project. */
async function openSuggestions(page: Page) {
  await type(page, "@gen")
  await expect.poll(() => popover(page), { timeout: 10_000 }).toBe(true)
}

describe("prompt history", () => {
  const page = composer()

  // Sends two prompts, so it makes real calls to the dev build's default model. Desktop 2.4.3 records a prompt in the
  // history only when it is sent to a session that already has messages, so the first one only opens the session. Going
  // further back than the latest entry corrupts the recalled text in the app itself, with Vim off as well.
  test("k recalls the last prompt and j goes back to the empty one", async () => {
    await submit(page(), "reply with just: one")
    await ensureIdle(page())
    await submit(page(), "reply with just: two")
    await ensureIdle(page())
    await setText(page(), "")
    await press(page(), "Escape")
    await type(page(), "k")
    expect(await text(page())).toBe("reply with just: two")
    await type(page(), "j")
    expect(await text(page())).toBe("")
  })
})

describe("suggestion popover", () => {
  const page = composer()

  test("Enter picks a mention, x deletes it whole and u brings it back", async () => {
    await setText(page(), "see ")
    await openSuggestions(page())
    await screenshot(page(), "popover")
    await press(page(), "ArrowDown", "ArrowUp")
    expect([await popover(page()), await mode(page())]).toEqual([true, "insert"])
    await press(page(), "Enter")
    await expect.poll(() => mentions(page())).toBe(1)
    await press(page(), "Escape")
    expect(await mode(page())).toBe("normal")
    await type(page(), "$x")
    expect(await mentions(page())).toBe(1)
    await type(page(), "x")
    expect([await mentions(page()), await text(page())]).toEqual([0, "see "])
    await type(page(), "u")
    expect(await mentions(page())).toBe(1)
  })

  test("Esc with the popover open closes it and stays in insert", async () => {
    await openSuggestions(page())
    await press(page(), "Escape")
    await expect.poll(() => popover(page())).toBe(false)
    expect(await mode(page())).toBe("insert")
  })

  test("in normal mode j and k move the popover selection and type nothing", async () => {
    await type(page(), "@")
    await expect.poll(() => popover(page()), { timeout: 10_000 }).toBe(true)
    await expect.poll(() => activeSuggestion(page())).not.toBeNull()
    const first = await activeSuggestion(page())
    await press(page(), "Control+[")
    expect([await popover(page()), await mode(page())]).toEqual([true, "normal"])
    await type(page(), "j")
    expect(await activeSuggestion(page())).not.toBe(first)
    expect(await text(page())).toBe("@")
    await type(page(), "k")
    expect(await activeSuggestion(page())).toBe(first)
  })
})
