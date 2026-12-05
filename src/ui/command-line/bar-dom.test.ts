import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { BAR_CLASS, CommandLineBar } from "./bar-dom"

let editor: HTMLElement
let bar: CommandLineBar

const barEl = () => document.querySelector<HTMLElement>(`.${BAR_CLASS}`)

beforeEach(() => {
  document.body.innerHTML =
    '<div data-component="composer"><div id="e"></div></div>'
  editor = document.getElementById("e")!
  bar = new CommandLineBar(window, () => "monospace")
  bar.attach(editor)
})

afterEach(() => bar.dispose())

describe("CommandLineBar", () => {
  it("draws the prefix and value with a block caret on the unit under it", () => {
    bar.render({ kind: "line", before: ":s/", at: "f", after: "oo" })
    expect(barEl()?.hidden).toBe(false)
    expect(barEl()?.textContent).toBe(":s/foo")
    expect(barEl()?.querySelector(`.${BAR_CLASS}-caret`)?.textContent).toBe("f")
    expect(barEl()?.style.fontFamily).toBe("monospace")
  })

  it("sits above the composer, from its left edge to its right", () => {
    const rect = (x: number, y: number, width: number, height: number) => () => ({ x, y, left: x, top: y, width, height, right: x + width, bottom: y + height }) as DOMRect
    document.querySelector('[data-component="composer"]')!.getBoundingClientRect = rect(100, 500, 600, 88)
    bar.render({ kind: "message", text: "x" })
    expect(barEl()?.style).toMatchObject({ left: "100px", top: "458px", width: "600px", height: "32px" })
  })

  it("follows the composer when it grows", () => {
    const composer = document.querySelector('[data-component="composer"]')!
    bar.render({ kind: "message", text: "x" })
    composer.getBoundingClientRect = () => ({ left: 100, top: 400, width: 600, height: 188, right: 700, bottom: 588 }) as DOMRect
    window.dispatchEvent(new Event("resize"))
    expect(barEl()?.style.top).toBe("358px")
  })

  it("keeps a blank block caret after the end of the line", () => {
    bar.render({ kind: "line", before: ":ab", at: "", after: "" })
    expect(barEl()?.querySelector(`.${BAR_CLASS}-caret`)?.textContent).toBe("\u00a0")
  })

  it("shows a message without a caret", () => {
    bar.render({ kind: "message", text: "Pattern not found: x" })
    expect(barEl()?.dataset.kind).toBe("message")
    expect(barEl()?.textContent).toBe("Pattern not found: x")
    expect(barEl()?.querySelector(`.${BAR_CLASS}-caret`)).toBeNull()
  })

  it("hides when there is nothing to show or the editor detaches", () => {
    bar.render({ kind: "message", text: "x" })
    bar.render(undefined)
    expect(barEl()?.hidden).toBe(true)
    bar.render({ kind: "message", text: "x" })
    bar.attach(undefined)
    expect(barEl()?.hidden).toBe(true)
  })

  it("leaves nothing behind once disposed", () => {
    bar.render({ kind: "message", text: "x" })
    bar.dispose()
    expect(barEl()).toBeNull()
  })
})
