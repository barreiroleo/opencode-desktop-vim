import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { CARET_CLASS, DomOverlay, MODE_ATTRIBUTE } from "./overlay-dom"

let editor: HTMLElement
let overlay: DomOverlay

beforeEach(() => {
  editor = document.createElement("div")
  editor.append("hello")
  document.body.replaceChildren(editor)
  overlay = new DomOverlay()
  overlay.attach(editor)
})

afterEach(() => overlay.dispose())

describe("DomOverlay", () => {
  it("leaves no trace after detaching or disposing", () => {
    overlay.caret("normal", 1)
    overlay.attach(undefined)
    expect(editor.hasAttribute(MODE_ATTRIBUTE)).toBe(false)
    expect(document.querySelector(`.${CARET_CLASS}`)).toBeNull()
    overlay.attach(editor)
    overlay.caret("normal", 1)
    overlay.dispose()
    expect(editor.hasAttribute(MODE_ATTRIBUTE)).toBe(false)
    expect(document.querySelector(`.${CARET_CLASS}`)).toBeNull()
  })

  it("does nothing for highlights when the API is missing", () => {
    expect(() => overlay.highlight("yank", [[0, 2]])).not.toThrow()
  })
})
