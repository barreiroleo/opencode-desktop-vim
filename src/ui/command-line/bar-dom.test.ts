import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { BAR_CLASS, CommandLineBar } from "./bar-dom"

let bar: CommandLineBar

const barEl = () => document.querySelector<HTMLElement>(`.${BAR_CLASS}`)
const composer = () => document.querySelector('[data-component="composer"]')!
const rect = (left: number, top: number, width: number, height: number) => () => ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect

beforeEach(() => {
  document.body.innerHTML = '<div data-component="composer"><div id="e"></div></div>'
  bar = new CommandLineBar(window, () => "monospace")
  bar.attach(document.getElementById("e")!)
})

afterEach(() => bar.dispose())

describe("CommandLineBar", () => {
  it("sits above the composer, from its left edge to its right, and follows it when it grows", () => {
    composer().getBoundingClientRect = rect(100, 500, 600, 88)
    bar.render({ kind: "message", text: "x" })
    expect(barEl()?.style).toMatchObject({ left: "100px", top: "458px", width: "600px", height: "32px" })
    composer().getBoundingClientRect = rect(100, 400, 600, 188)
    window.dispatchEvent(new Event("resize"))
    expect(barEl()?.style.top).toBe("358px")
  })

  it("keeps a blank block caret after the end of the line", () => {
    bar.render({ kind: "line", before: ":ab", at: "", after: "" })
    expect(barEl()?.querySelector(`.${BAR_CLASS}-caret`)?.textContent).toBe(" ")
  })
})
