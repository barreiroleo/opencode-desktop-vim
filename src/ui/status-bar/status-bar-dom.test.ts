import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { STATUS_BAR_CLASS, StatusBar } from "./status-bar-dom"

let editor: HTMLElement
let bar: StatusBar
let host: HTMLElement

const el = () => host.querySelector<HTMLElement>(`.${STATUS_BAR_CLASS}`)!

beforeEach(() => {
  document.body.innerHTML = '<form data-component="composer"><div id="e"></div></form><div id="slot"></div>'
  editor = document.getElementById("e")!
  host = document.getElementById("slot")!
  document.querySelector('[data-component="composer"]')!.getBoundingClientRect = () => ({ left: 0, top: 0, width: 600, height: 80, right: 600, bottom: 80 }) as DOMRect
  bar = new StatusBar(window, () => "monospace")
  host.append(bar.element())
})

afterEach(() => bar.dispose())

describe("StatusBar", () => {
  it("is hidden until a composer editor is attached", () => {
    bar.render({ kind: "mode", text: "-- NORMAL --" })
    expect(el().hidden).toBe(true)
    bar.attach(editor)
    expect(el().hidden).toBe(false)
    expect(el().textContent).toBe("-- NORMAL --")
    expect(el().style.fontFamily).toBe("monospace")
  })

  it("hides when the editor detaches or leaves the document", () => {
    bar.attach(editor)
    bar.render({ kind: "mode", text: "x" })
    bar.attach(undefined)
    expect(el().hidden).toBe(true)
    bar.attach(editor)
    expect(el().hidden).toBe(false)
    editor.remove()
    window.dispatchEvent(new Event("resize"))
    expect(el().hidden).toBe(true)
  })

  it("hides when the composer has no size, as in a cached screen that is not shown", () => {
    bar.attach(editor)
    bar.render({ kind: "mode", text: "x" })
    document.querySelector('[data-component="composer"]')!.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }) as DOMRect
    window.dispatchEvent(new Event("resize"))
    expect(el().hidden).toBe(true)
  })

  it("draws a command line with a caret block, and a message", () => {
    bar.attach(editor)
    bar.render({ kind: "line", before: ":s/", at: "f", after: "oo" })
    expect(el().textContent).toBe(":s/foo")
    expect(el().dataset.kind).toBe("line")
    expect(el().querySelector(`.${STATUS_BAR_CLASS}-caret`)?.textContent).toBe("f")
    bar.render({ kind: "message", text: "E486" })
    expect(el().querySelector(`.${STATUS_BAR_CLASS}-caret`)).toBeNull()
  })

  it("hides without a view (Vim turned off)", () => {
    bar.attach(editor)
    bar.render({ kind: "mode", text: "x" })
    bar.render(undefined)
    expect(el().hidden).toBe(true)
  })

  it("removes its element once disposed", () => {
    bar.dispose()
    expect(el()).toBeNull()
  })
})
