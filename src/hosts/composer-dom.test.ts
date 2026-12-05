import { beforeEach, describe, expect, it, vi } from "vitest"
import { ComposerDomEditor, isSynthetic } from "./composer-dom"

let editor: HTMLElement
let host: ComposerDomEditor
let exec: ReturnType<typeof vi.fn>

beforeEach(() => {
  editor = document.createElement("div")
  editor.append("a😀b")
  document.body.replaceChildren(editor)
  // happy-dom has no execCommand; record the call and the selected text instead.
  exec = vi.fn()
  document.execCommand = exec as unknown as typeof document.execCommand
  host = new ComposerDomEditor(editor)
})

describe("ComposerDomEditor", () => {
  it("replace selects the whole grapheme and inserts through execCommand", () => {
    let selected = ""
    exec.mockImplementation(() => void (selected = window.getSelection()!.toString()))
    host.replace(1, 2, "x")
    expect(selected).toBe("😀")
    expect(exec).toHaveBeenCalledWith("insertText", false, "x")
  })

  it("replace with empty text deletes, and multiline text goes in as escaped HTML", () => {
    host.replace(0, 1, "")
    expect(exec).toHaveBeenLastCalledWith("delete")
    host.replace(0, 0, "<\nb")
    expect(exec).toHaveBeenLastCalledWith("insertHTML", false, "&lt;\nb")
  })

  it("adds a placeholder newline when a trailing newline ends the editor, so typing lands after it", () => {
    host.replace(3, 3, "\n")
    expect(exec).toHaveBeenLastCalledWith("insertHTML", false, "\n\n")
    host.replace(1, 1, "\n")
    expect(exec).toHaveBeenLastCalledWith("insertHTML", false, "\n")
  })

  it("setCursor and snapshot agree on grapheme offsets", () => {
    host.setCursor(2)
    expect(host.snapshot()).toEqual({ text: host.snapshot().text, cursor: 2 })
    expect(host.snapshot().text).toHaveLength(3)
  })

  it("dispatches marked synthetic keydowns", () => {
    const seen: KeyboardEvent[] = []
    editor.addEventListener("keydown", (event) => seen.push(event))
    host.dispatch("history.previous")
    expect(seen[0]!.key).toBe("ArrowUp")
    expect(isSynthetic(seen[0]!)).toBe(true)
    expect(isSynthetic(new KeyboardEvent("keydown"))).toBe(false)
  })

  it("inserts a line break through the app's own Shift+Enter command", () => {
    host.lineBreak()
    expect(exec).toHaveBeenLastCalledWith("insertLineBreak")
  })

  it("tracks composition and popover state", () => {
    expect(host.status()).toEqual({ composing: false, popoverOpen: false })
    editor.dispatchEvent(new Event("compositionstart"))
    const popover = document.createElement("div")
    popover.dataset.component = "composer-suggestions"
    document.body.append(popover)
    expect(host.status()).toEqual({ composing: true, popoverOpen: true })
    host.dispose()
    editor.dispatchEvent(new Event("compositionend"))
    expect(host.status().composing).toBe(true)
  })
})
