import { describe, expect, test } from "vitest"
import { composer } from "../support/harness.ts"
import { commandLine, modeText, normalAt, statusBar, type } from "../support/page.ts"
import type { Page } from "playwright-core"

const visible = (page: Page, selector: string) => page.evaluate((sel) => !!document.querySelector<HTMLElement>(sel) && !document.querySelector<HTMLElement>(sel)!.hidden, selector)

// Every describe starts the app again, since the server reads the plugin options at startup.

describe("statusBar on, mode text off", () => {
  const page = composer({ vim: { statusBar: true, composer: { modeIndicator: false } } })

  test("the status bar shows the mode and takes over the command line", async () => {
    expect(await statusBar(page())).toBe("-- INSERT --")
    expect(await modeText(page())).toBeNull()
    expect(await visible(page(), ".vim-stripe")).toBe(true)
    await normalAt(page(), "foo")
    await type(page(), ":s/foo")
    expect(await statusBar(page())).toBe(":s/foo")
    expect(await commandLine(page())).toBeNull()
  })

  test("the status bar hides while no composer is on screen", async () => {
    await page().getByLabel("Home").click()
    await expect.poll(() => statusBar(page())).toBeNull()
  })
})

describe("border off, options without the vim wrapper", () => {
  const page = composer({ composer: { modeBorder: false } })

  test("the mode text shows and the stripe does not", async () => {
    expect(await modeText(page())).toBe("-- INSERT --")
    expect(await visible(page(), ".vim-stripe")).toBe(false)
  })
})

describe("every indicator off", () => {
  const page = composer({ vim: { composer: { modeIndicator: false, modeBorder: false } } })

  test("neither the mode text nor the stripe nor the bar show", async () => {
    await normalAt(page(), "foo")
    expect([await visible(page(), ".vim-mode"), await visible(page(), ".vim-stripe"), await statusBar(page())]).toEqual([false, false, null])
  })
})
