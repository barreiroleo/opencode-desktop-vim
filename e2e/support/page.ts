import { expect } from "vitest"
import type { Page } from "playwright-core"
import { ARTIFACTS } from "./env.ts"

export const EDITOR = '[data-component="composer-editor"]'
const SUBMIT = '[data-action="composer-submit"]'

/** Waits two frames, which is when the plugin has painted what a key changed. */
export const settle = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

export async function press(page: Page, ...keys: string[]) {
  for (const key of keys) {
    await page.keyboard.press(key)
    await settle(page)
  }
}

export async function type(page: Page, keys: string) {
  await page.keyboard.type(keys, { delay: 15 })
  await settle(page)
}

/** The editor text, without the trailing newline the browser keeps after a line break. */
export const text = (page: Page) => page.evaluate((sel) => document.querySelector<HTMLElement>(sel)?.innerText.replace(/\n$/, "") ?? null, EDITOR)

/** The engine mode, which the plugin writes on the editor. Absent until the first mode change. */
export const mode = (page: Page) => page.evaluate((sel) => document.querySelector(sel)?.getAttribute("data-vim-mode") ?? null, EDITOR)

/** The text of a plugin element, or null while it is missing or hidden. */
const shown = (page: Page, selector: string) =>
  page.evaluate((sel) => {
    const el = document.querySelector<HTMLElement>(sel)
    return el && !el.hidden ? (el.textContent ?? "").trimEnd() : null
  }, selector)

/** The mode text at the right end of the composer toolbar, such as `-- NORMAL -- 2d`. */
export const modeText = (page: Page) => shown(page, ".vim-mode")
/** The command line or message bar above the composer. */
export const commandLine = (page: Page) => shown(page, ".vim-cmdline")
/** The window-wide status bar. */
export const statusBar = (page: Page) => shown(page, ".vim-statusbar")

export const highlights = (page: Page) => page.evaluate(() => [...((CSS as unknown as { highlights?: Map<string, unknown> }).highlights?.keys() ?? [])])

/** The caret offset in the text, counting a line break as one character. */
export const caret = (page: Page) =>
  page.evaluate((sel) => {
    const editor = document.querySelector(sel)
    const selection = getSelection()
    if (!editor || !selection?.rangeCount || !selection.anchorNode) return -1
    const range = document.createRange()
    range.selectNodeContents(editor)
    range.setEnd(selection.anchorNode, selection.anchorOffset)
    const before = range.cloneContents()
    return (before.textContent?.length ?? 0) + before.querySelectorAll("br").length
  }, EDITOR)

/** The centre of character `index` in the first text node of the editor. */
export const charPoint = (page: Page, index: number): Promise<{ x: number; y: number }> =>
  page.evaluate(
    ({ sel, at }) => {
      const node = document.createTreeWalker(document.querySelector(sel)!, NodeFilter.SHOW_TEXT).nextNode()!
      const range = document.createRange()
      range.setStart(node, at)
      range.setEnd(node, at + 1)
      const box = range.getBoundingClientRect()
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    },
    { sel: EDITOR, at: index },
  )

/** Dispatches a synthetic keydown on the editor and tells whether the plugin handled it (`preventDefault`). */
export interface KeyInit {
  key: string
  keyCode?: number
  altKey?: boolean
  metaKey?: boolean
  isComposing?: boolean
}

export const keydown = (page: Page, init: KeyInit): Promise<boolean> =>
  page.evaluate(
    ({ sel, eventInit }) => {
      const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...eventInit })
      document.querySelector(sel)!.dispatchEvent(event)
      return event.defaultPrevented
    },
    { sel: EDITOR, eventInit: init },
  )

export async function screenshot(page: Page, name: string) {
  await page.screenshot({ path: `${ARTIFACTS}/${name}.png` })
}

/** An empty composer in insert mode on the new session screen, which is where a user who clicked "New session" is. */
export async function freshComposer(page: Page) {
  const inSession = await page.evaluate(() => !!document.querySelector('[data-component="user-message"]'))
  if (inSession || !(await page.$(EDITOR))) await page.getByLabel("New session").click()
  await page.waitForSelector(EDITOR)
  await setText(page, "")
}

/** Sends `prompt` from insert mode. The first send turns the new session screen into a session. */
export async function submit(page: Page, prompt: string) {
  await setText(page, prompt)
  await press(page, "Enter")
  await expect.poll(() => lastUserMessage(page), { timeout: 15_000 }).toContain(prompt)
}

/** Replaces the editor text while in insert mode, without leaving it. */
export async function setText(page: Page, value: string) {
  await page.click(EDITOR)
  if ((await mode(page)) !== "insert") {
    await press(page, "Escape")
    await type(page, "i")
  }
  await page.evaluate((sel) => {
    const editor = document.querySelector<HTMLElement>(sel)!
    editor.focus()
    document.execCommand("selectAll")
    document.execCommand("delete")
  }, EDITOR)
  const lines = value.split("\n")
  for (const [index, line] of lines.entries()) {
    if (index) await page.keyboard.press("Shift+Enter")
    if (line) await page.keyboard.insertText(line)
  }
  await settle(page)
}

/** Text in the editor, in normal mode, with the caret moved by `motion`. */
export async function normalAt(page: Page, value: string, motion = "0") {
  await setText(page, value)
  await press(page, "Escape")
  await type(page, motion)
}

/** Whether the session is generating, which is when the send button turns into Stop. */
export const generating = (page: Page) => page.evaluate((sel) => document.querySelector(sel)?.getAttribute("aria-label") === "Stop", SUBMIT)

/** Waits for the session to be idle, then interrupts it first if it is not. */
export async function ensureIdle(page: Page) {
  if (await generating(page)) {
    await page.click(EDITOR)
    await press(page, "Escape", "Escape")
  }
  await expect.poll(() => generating(page), { timeout: 20_000 }).toBe(false)
}

export const lastUserMessage = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-component="user-message"]')].at(-1)?.innerText ?? "")
