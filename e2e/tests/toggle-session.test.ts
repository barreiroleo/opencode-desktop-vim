import { afterAll, describe, expect, test } from "vitest"
import { composer } from "../support/harness.ts"
import { EDITOR, ensureIdle, mode, modeText, normalAt, press, setText, submit, text, type } from "../support/page.ts"
import type { Page } from "playwright-core"

const bound = (page: Page) => page.evaluate((sel) => document.querySelector(sel)?.getAttribute("data-vim-mode") !== undefined, EDITOR)
const reload = async (page: Page) => {
  await page.reload()
  await page.waitForSelector(EDITOR)
}

describe("session switch", () => {
  const page = composer()

  // Sends a prompt, so it makes a real call to the dev build's default model.
  test("coming back to a session resets the mode and the pending keys", async () => {
    await submit(page(), "reply with just: ok")
    await ensureIdle(page())
    await normalAt(page(), "foo bar")
    await type(page(), "2d")
    expect(await modeText(page())).toBe("-- NORMAL -- 2d")

    const tab = await page().getAttribute('[data-slot="tab-link"][aria-current="page"]', "href")
    await page().getByLabel("New session").click()
    await page().waitForSelector(EDITOR)
    await page().click(`[data-slot="tab-link"][href="${tab}"]`)
    await page().waitForSelector(`[data-slot="tab-link"][href="${tab}"][aria-current="page"]`)
    await expect.poll(() => modeText(page())).toBe("-- INSERT --")
    expect(await bound(page())).toBe(true)
  })
})

describe("/vim toggle", () => {
  const page = composer()

  async function toggle() {
    await setText(page(), "")
    await type(page(), "/vim")
    await page().waitForSelector('[data-component="composer-suggestions"]')
    await press(page(), "Enter")
  }

  // A failure halfway would leave Vim off for the files that follow.
  afterAll(async () => {
    if ((await modeText(page())) === null) await toggle()
  })

  test("turns Vim off and on, and the choice survives a reload", async () => {
    await toggle()
    await expect.poll(() => modeText(page())).toBeNull()
    await page().click(EDITOR)
    await type(page(), "hello")
    await press(page(), "Escape")
    await type(page(), "dd")
    expect(await text(page())).toContain("hellodd") // with Vim off, keys type as they are
    await reload(page())
    await expect.poll(() => modeText(page())).toBeNull()

    await toggle()
    await expect.poll(() => modeText(page())).toBe("-- INSERT --")
    await reload(page())
    await expect.poll(() => modeText(page())).toBe("-- INSERT --")
    expect(await mode(page())).not.toBe("normal")
  })
})
