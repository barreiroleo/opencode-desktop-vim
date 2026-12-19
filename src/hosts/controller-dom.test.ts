import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest"
import { ComposerDomEditor } from "./composer-dom"
import { VimController } from "./controller-dom"
import type { HostEditor, Key, Mode, Selection, VimEngine } from "../core/ports"

class FakeEngine implements VimEngine {
  current: Mode = "normal"
  consume = true
  keys: string[] = []
  hosts: HostEditor[] = []
  suspended = 0
  resets = 0
  selected: Selection[] = []
  select(selection: Selection) {
    this.selected.push(selection)
  }
  handleKey(key: Key, host: HostEditor) {
    this.keys.push(key.key)
    this.hosts.push(host)
    return { consumed: this.consume }
  }
  mode() {
    return this.current
  }
  pending() {
    return false
  }
  focus(host: HostEditor) {
    this.hosts.push(host)
  }
  suspend() {
    this.suspended++
  }
  reset() {
    this.resets++
    this.current = "insert"
  }
}

const makeEditor = () => {
  const editor = document.createElement("div")
  editor.setAttribute("data-component", "composer-editor")
  editor.setAttribute("contenteditable", "true")
  editor.tabIndex = 0
  editor.append("hello")
  document.body.append(editor)
  return editor
}

const keydown = (target: Element, init: KeyboardEventInit) => {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init })
  target.dispatchEvent(event)
  return event
}

let engine: FakeEngine
let controller: VimController
let overlay: { attach: Mock<(editor: HTMLElement | undefined) => void> }
let modes: Mode[]
let editor: HTMLElement

beforeEach(() => {
  document.body.replaceChildren()
  engine = new FakeEngine()
  overlay = { attach: vi.fn() }
  modes = []
  controller = new VimController({ engine, overlay, onMode: (mode) => modes.push(mode) })
  controller.start()
  editor = makeEditor()
})

afterEach(() => controller.dispose())

describe("VimController keys", () => {
  it("stops a consumed key before the app sees it", () => {
    const appSaw = vi.fn()
    document.body.addEventListener("keydown", appSaw)
    const event = keydown(editor, { key: "x" })
    expect(event.defaultPrevented).toBe(true)
    expect(appSaw).not.toHaveBeenCalled()
    expect(engine.keys).toEqual(["x"])
  })

  it("does not route keys from outside the editor", () => {
    keydown(document.body, { key: "x" })
    expect(engine.keys).toEqual([])
  })

  it("ignores events the host adapter dispatched itself", () => {
    new ComposerDomEditor(editor).dispatch("submit")
    expect(engine.keys).toEqual([])
  })

  it("publishes mode changes after a key", () => {
    engine.current = "insert"
    keydown(editor, { key: "i" })
    expect(modes).toEqual(["insert"])
  })
})

describe("VimController typed input", () => {
  const beforeInput = (inputType: string, target: Element = editor) => {
    const event = new InputEvent("beforeinput", { bubbles: true, cancelable: true, inputType, data: "x" })
    target.dispatchEvent(event)
    return event
  }

  it.each(["insertText", "insertCompositionText", "insertReplacementText", "insertFromDrop"])(
    "cancels %s outside insert mode",
    (inputType) => {
      expect(beforeInput(inputType).defaultPrevented).toBe(true)
    },
  )

  it("leaves paste and history alone outside insert mode", () => {
    expect(beforeInput("insertFromPaste").defaultPrevented).toBe(false)
    expect(beforeInput("historyUndo").defaultPrevented).toBe(false)
  })

  it("lets insert mode type", () => {
    engine.current = "insert"
    expect(beforeInput("insertText").defaultPrevented).toBe(false)
  })

  it("lets the host adapter's own edits through in normal mode", () => {
    editor.focus()
    getSelection()!.selectAllChildren(editor)
    let prevented: boolean | undefined
    editor.addEventListener("beforeinput", (e) => (prevented = e.defaultPrevented))
    document.execCommand = vi.fn(() => {
      prevented = beforeInput("insertText").defaultPrevented
      return true
    })
    new ComposerDomEditor(editor).replace(0, 1, "x")
    expect(prevented).toBe(false)
  })

  it("ignores inputs outside the composer and when disabled", () => {
    expect(beforeInput("insertText", document.body).defaultPrevented).toBe(false)
    controller.disable()
    expect(beforeInput("insertText").defaultPrevented).toBe(false)
  })
})

describe("VimController composition", () => {
  const compose = (target: Element, type: "compositionstart" | "compositionend") =>
    target.dispatchEvent(new CompositionEvent(type, { bubbles: true }))

  it("undoes what a composition typed outside insert mode", () => {
    editor.focus()
    const undo = vi.spyOn(ComposerDomEditor.prototype, "undo")
    compose(editor, "compositionstart")
    editor.append("á")
    document.execCommand = vi.fn(() => (editor.textContent = "hello", true))
    compose(editor, "compositionend")
    expect(undo).toHaveBeenCalled()
    expect(editor.textContent).toBe("hello")
    undo.mockRestore()
  })

  it("leaves a composition in insert mode alone", () => {
    engine.current = "insert"
    const undo = vi.spyOn(ComposerDomEditor.prototype, "undo")
    compose(editor, "compositionstart")
    editor.append("á")
    compose(editor, "compositionend")
    expect(undo).not.toHaveBeenCalled()
    undo.mockRestore()
  })
})

describe("VimController AltGr", () => {
  it("reports AltGr as a plain key, even when the platform adds Ctrl and Alt", () => {
    keydown(editor, { key: "{", ctrlKey: true, altKey: true, modifierAltGraph: true })
    expect(engine.keys).toEqual(["{"])
  })

})

describe("VimController lifecycle", () => {
  it("binds the focused editor and rebinds when the app replaces it", () => {
    editor.focus()
    const first = engine.hosts.at(-1)
    const replacement = makeEditor()
    replacement.focus()
    expect(engine.hosts.at(-1)).not.toBe(first)
    expect(overlay.attach).toHaveBeenLastCalledWith(replacement)
  })

  it("suspends when focus leaves the editor", () => {
    editor.focus()
    editor.blur()
    expect(engine.suspended).toBe(1)
  })

  it("resets to the default mode and tells the listener", () => {
    controller.reset()
    expect(engine.resets).toBe(1)
    expect(modes).toEqual(["insert"])
  })

  it("restores spellcheck when the plugin is disabled", () => {
    keydown(editor, { key: "x" })
    expect(editor.getAttribute("spellcheck")).toBe("false")
    controller.disable()
    expect(editor.hasAttribute("spellcheck")).toBe(false)
  })

  it("attaches the overlay again when Vim is turned back on with the editor still focused", () => {
    editor.focus()
    controller.disable()
    controller.enable()
    expect(overlay.attach).toHaveBeenLastCalledWith(editor)
  })

  it("passes everything through once disabled and routes again when enabled", () => {
    controller.disable()
    expect(keydown(editor, { key: "x" }).defaultPrevented).toBe(false)
    expect(engine.keys).toEqual([])
    expect(overlay.attach).toHaveBeenLastCalledWith(undefined)
    controller.enable()
    keydown(editor, { key: "x" })
    expect(engine.keys).toEqual(["x"])
  })

  it("stops listening after dispose", () => {
    controller.dispose()
    keydown(editor, { key: "x" })
    expect(engine.keys).toEqual([])
    controller.start()
  })
})

describe("VimController mouse selection", () => {
  const selectThenRelease = (anchor: number, focus: number) => {
    const text = editor.firstChild!
    window.getSelection()!.setBaseAndExtent(text, anchor, text, focus)
    editor.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }))
  }

  it("hands the engine a native selection outside insert mode, keeping its direction", () => {
    selectThenRelease(4, 1)
    expect(engine.selected).toEqual([{ anchor: 4, head: 1 }])
  })

  it("leaves a plain click to the caret redraw", () => {
    selectThenRelease(2, 2)
    expect(engine.selected).toEqual([])
  })

  it("does not take over the selection in insert mode", () => {
    engine.current = "insert"
    selectThenRelease(1, 4)
    expect(engine.selected).toEqual([])
  })
})
