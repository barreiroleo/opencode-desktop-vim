import { describe, expect, test } from "vitest"
import { composer } from "../support/harness.ts"
import { highlights, normalAt, text, type } from "../support/page.ts"

// The unnamed register mirrors the system clipboard, so these tests write to the clipboard of the machine.
describe("clipboard", () => {
  const page = composer()

  test("a yank flashes the yanked text and the flash goes away", async () => {
    await normalAt(page(), "foo bar")
    await type(page(), "yiw")
    expect(await highlights(page())).toContain("vim-yank")
    await expect.poll(() => highlights(page()), { timeout: 3_000 }).not.toContain("vim-yank")
  })

  test("p puts the yanked text", async () => {
    await normalAt(page(), "foo bar")
    await type(page(), "yiw$p")
    expect(await text(page())).toBe("foo barfoo")
  })

  test("p puts text copied outside the editor", async () => {
    await page().evaluate(() => navigator.clipboard.writeText("EXT"))
    await normalAt(page(), "a b")
    await type(page(), "p")
    await expect.poll(() => text(page())).toBe("aEXT b")
  })
})
