import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { CARET_CLASS, DomOverlay, MODE_ATTRIBUTE } from "./overlay-dom"

let editor: HTMLElement
let overlay: DomOverlay

const caretEl = () => document.querySelector<HTMLElement>(`.${CARET_CLASS}`)

beforeEach(() => {
  editor = document.createElement("div")
  editor.append("hello")
  document.body.replaceChildren(editor)
  overlay = new DomOverlay()
  overlay.attach(editor)
})

afterEach(() => overlay.dispose())

describe("DomOverlay", () => {
  it("marks the editor and shows a block caret outside insert mode", () => {
    overlay.caret("normal", 1)
    expect(editor.getAttribute(MODE_ATTRIBUTE)).toBe("normal")
    expect(caretEl()?.hidden).toBe(false)
  })

  it("hides the block caret in insert mode and on clear", () => {
    overlay.caret("normal", 1)
    overlay.caret("insert", 1)
    expect(editor.getAttribute(MODE_ATTRIBUTE)).toBe("insert")
    expect(caretEl()?.hidden).toBe(true)
    overlay.caret("visual", 0)
    overlay.clear()
    expect(caretEl()?.hidden).toBe(true)
  })

  it("leaves no trace after detaching or disposing", () => {
    overlay.caret("normal", 1)
    overlay.attach(undefined)
    expect(editor.hasAttribute(MODE_ATTRIBUTE)).toBe(false)
    expect(caretEl()).toBeNull()
  })

  it("does nothing for highlights when the API is missing", () => {
    expect(() => overlay.highlight("yank", [[0, 2]])).not.toThrow()
  })

  it("draws highlights through the Custom Highlight API when the browser has it", () => {
    const registry = new Map<string, unknown>()
    class FakeHighlight {
      readonly ranges: Range[]
      constructor(...ranges: Range[]) {
        this.ranges = ranges
      }
    }
    Object.assign(window, { CSS: { highlights: registry } })
    Object.assign(globalThis, { Highlight: FakeHighlight })
    overlay.highlight("visual", [[1, 3]])
    const drawn = registry.get("vim-visual") as FakeHighlight
    expect(drawn.ranges.map(String)).toEqual(["el"])
    overlay.clear()
    expect(registry.size).toBe(0)
    Reflect.deleteProperty(window, "CSS")
    Reflect.deleteProperty(globalThis, "Highlight")
  })
})
