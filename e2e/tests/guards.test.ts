import { describe, expect, test } from "vitest"
import { composer } from "../support/harness.ts"
import { caret, keydown, mode, normalAt, press, text, type } from "../support/page.ts"

describe("keys the plugin leaves alone", () => {
  const page = composer()

  test("Alt, IME and Meta combinations in normal mode", async () => {
    await normalAt(page(), "abc")
    expect(await keydown(page(), { key: "l" })).toBe(true)
    expect(await keydown(page(), { key: "x", altKey: true })).toBe(true) // swallowed, so Alt+x never types
    expect(await keydown(page(), { key: "x", keyCode: 229 })).toBe(false) // an IME is composing
    expect(await keydown(page(), { key: "x", isComposing: true })).toBe(false)
    expect(await keydown(page(), { key: "x", metaKey: true })).toBe(false) // an app or OS shortcut
    expect(await text(page())).toBe("abc")
  })

  test("Alt+x in insert mode reaches the app", async () => {
    expect(await keydown(page(), { key: "x", altKey: true })).toBe(false)
  })
})

describe("scroll chords", () => {
  const page = composer()
  const lines = Array.from({ length: 40 }, (_, i) => `line ${i}`).join("\n")

  test("Ctrl-D and Ctrl-U move the caret by half a page", async () => {
    await normalAt(page(), lines, "gg0")
    await press(page(), "Control+d")
    expect(await caret(page())).toBeGreaterThan(0)
    await press(page(), "Control+u")
    expect(await caret(page())).toBe(0)
    expect([await text(page()), await mode(page())]).toEqual([lines, "normal"])
  })

  test("Ctrl-E, Ctrl-Y, Ctrl-F and Ctrl-B change nothing", async () => {
    await normalAt(page(), lines, "gg0")
    await press(page(), "Control+e", "Control+y", "Control+f", "Control+b")
    expect([await caret(page()), await text(page())]).toEqual([0, lines])
  })
})
