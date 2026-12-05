import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { STATUS_BAR_CLASS, StatusBar } from "./status-bar-dom"

let editor: HTMLElement
let bar: StatusBar

const el = () => document.querySelector<HTMLElement>(`.${STATUS_BAR_CLASS}`)!
const sized = (width: number, height: number) => () => ({ left: 0, top: 0, width, height, right: width, bottom: height }) as DOMRect

beforeEach(() => {
  document.body.innerHTML = '<form data-component="composer"><div id="e"></div></form><div id="slot"></div>'
  editor = document.getElementById("e")!
  document.querySelector('[data-component="composer"]')!.getBoundingClientRect = sized(600, 80)
  bar = new StatusBar(window, () => "monospace")
  document.getElementById("slot")!.append(bar.element())
  bar.attach(editor)
})

afterEach(() => bar.dispose())

describe("StatusBar", () => {
  it("hides when the editor leaves the document", () => {
    bar.render({ kind: "mode", text: "x" })
    expect(el().hidden).toBe(false)
    editor.remove()
    window.dispatchEvent(new Event("resize"))
    expect(el().hidden).toBe(true)
  })

  it("hides when the composer has no size, as in a cached screen that is not shown", () => {
    bar.render({ kind: "mode", text: "x" })
    document.querySelector('[data-component="composer"]')!.getBoundingClientRect = sized(0, 0)
    window.dispatchEvent(new Event("resize"))
    expect(el().hidden).toBe(true)
  })

  it("draws a message without a caret", () => {
    bar.render({ kind: "line", before: ":s/", at: "f", after: "oo" })
    expect(el().querySelector(`.${STATUS_BAR_CLASS}-caret`)?.textContent).toBe("f")
    bar.render({ kind: "message", text: "E486" })
    expect(el().querySelector(`.${STATUS_BAR_CLASS}-caret`)).toBeNull()
  })
})
