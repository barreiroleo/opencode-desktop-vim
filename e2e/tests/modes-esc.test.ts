import { describe, expect, test } from "vitest"
import { composer } from "../support/harness.ts"
import { EDITOR, ensureIdle, generating, lastUserMessage, modeText, mode, press, setText, submit, text, type } from "../support/page.ts"

// These tests send prompts, so they make real calls to the dev build's default model.
const LONG = "Write an extremely long essay (4000 words) about the history of "

describe("Esc and Enter with a session", () => {
  const page = composer()

  async function startGenerating(topic: string) {
    await submit(page(), LONG + topic)
    await expect.poll(() => generating(page()), { timeout: 15_000 }).toBe(true)
    await page().click(EDITOR)
  }

  test("Enter in insert sends the prompt as typed", async () => {
    await setText(page(), LONG + "bicycles")
    const typed = await text(page())
    await press(page(), "Enter")
    await expect.poll(() => generating(page()), { timeout: 15_000 }).toBe(true)
    expect(await lastUserMessage(page())).toContain(typed!)
    await ensureIdle(page())
  })

  test("Esc in insert only leaves insert, then Esc in normal interrupts the session", async () => {
    await startGenerating("trains")
    await press(page(), "Escape")
    await page().waitForTimeout(500)
    expect([await mode(page()), await generating(page())]).toEqual(["normal", true])
    await press(page(), "Escape")
    await expect.poll(() => generating(page()), { timeout: 10_000 }).toBe(false)
  })

  test("Esc with a pending operator or count only cancels it", async () => {
    await startGenerating("ships")
    await press(page(), "Escape")
    await type(page(), "d")
    await press(page(), "Escape")
    await page().waitForTimeout(500)
    expect([await modeText(page()), await generating(page())]).toEqual(["-- NORMAL --", true])
    await type(page(), "2")
    await press(page(), "Escape")
    await page().waitForTimeout(500)
    expect(await generating(page())).toBe(true)
    await press(page(), "Escape")
    await expect.poll(() => generating(page()), { timeout: 10_000 }).toBe(false)
  })

  test("Enter in normal sends the prompt and empties the editor", async () => {
    await setText(page(), "reply with just: ok")
    await press(page(), "Escape")
    await press(page(), "Enter")
    await expect.poll(() => lastUserMessage(page())).toContain("reply with just: ok")
    expect(await text(page())).toBe("")
    await ensureIdle(page())
  })
})
