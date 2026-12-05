import { describe, expect, test } from "vitest"
import { composer } from "../support/harness.ts"
import { commandLine, modeText, normalAt, statusBar, type } from "../support/page.ts"

describe("default indicators", () => {
  const page = composer()

  test("the stripe covers the composer and the mode text sits in the toolbar", async () => {
    const { stripe, box } = await page().evaluate(() => {
      const rect = (el: Element | null) => (el ? ["left", "top", "width", "height"].map((k) => Math.round(el.getBoundingClientRect()[k as "left"])) : null)
      return { stripe: rect(document.querySelector(".vim-stripe")), box: rect(document.querySelector('[data-component="composer"]')) }
    })
    expect(stripe).toEqual(box)
    expect(await modeText(page())).toBe("-- INSERT --")
  })

  test("the status bar is off and messages show above the composer", async () => {
    await normalAt(page(), "foo")
    await type(page(), ":s/foo")
    expect(await commandLine(page())).toBe(":s/foo")
    expect(await statusBar(page())).toBeNull()
  })
})
