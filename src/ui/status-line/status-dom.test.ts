import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { BAR_CLASS, StatusBar, placeStatus } from "./status-dom"

const box = (left: number, top: number, width: number, height: number) => ({ left, top, right: left + width, height })
const rect = (left: number, top: number, width: number, height: number) => () => ({ ...box(left, top, width, height), x: left, y: top, width, bottom: top + height }) as DOMRect

describe("placeStatus", () => {
  const controls = box(150, 970, 630, 44)
  const actions = box(790, 978, 30, 28)

  it("takes the free room between the last control and the send button", () => {
    expect(placeStatus(controls, box(300, 980, 100, 28), actions, 830, false)).toEqual({ left: 408, top: 970, width: 374, height: 44, covers: false })
  })

  it("drops the mode when the free room is too small", () => {
    expect(placeStatus(controls, box(700, 980, 80, 28), actions, 830, false)).toBeUndefined()
  })

  it("lets a command line or message cover the controls instead", () => {
    expect(placeStatus(controls, box(700, 980, 80, 28), actions, 830, true)).toEqual({ left: 150, top: 970, width: 632, height: 44, covers: true })
  })

  it("wants more room for a command line than for the mode", () => {
    const last = box(450, 980, 100, 28)
    expect(placeStatus(controls, last, actions, 830, false)).toMatchObject({ covers: false })
    expect(placeStatus(controls, last, actions, 830, true)).toMatchObject({ covers: true })
  })

  it("hides even a command line when the toolbar is too narrow for it", () => {
    expect(placeStatus(box(150, 970, 60, 44), box(150, 980, 60, 28), box(190, 978, 30, 28), 230, true)).toBeUndefined()
  })

  it("uses the composer edge when there is no send button, and the controls' start when there are no controls", () => {
    expect(placeStatus(controls, undefined, undefined, 830, false)).toMatchObject({ left: 158, width: 664 })
  })
})

let editor: HTMLElement
let bar: StatusBar

const barEl = () => document.querySelector<HTMLElement>(`.${BAR_CLASS}`)
const part = (selector: string) => document.querySelector<HTMLElement>(selector)!

beforeEach(() => {
  document.body.innerHTML =
    '<form data-component="composer"><div id="e"></div><div data-slot="composer-controls"><div><button id="last"></button></div></div><div data-slot="composer-actions"></div></form>'
  editor = document.getElementById("e")!
  part('[data-component="composer"]').getBoundingClientRect = rect(100, 928, 730, 88)
  part('[data-slot="composer-controls"]').getBoundingClientRect = rect(150, 972, 630, 44)
  part("#last").getBoundingClientRect = rect(200, 980, 100, 28)
  part('[data-slot="composer-actions"]').getBoundingClientRect = rect(790, 980, 30, 28)
  bar = new StatusBar(window, () => "monospace")
  bar.attach(editor)
})

afterEach(() => bar.dispose())

describe("StatusBar", () => {
  it("shows the mode in the toolbar's free room", () => {
    bar.render({ kind: "mode", text: "-- NORMAL --" })
    expect(barEl()?.hidden).toBe(false)
    expect(barEl()?.textContent).toBe("-- NORMAL --")
    expect(barEl()?.dataset).toMatchObject({ kind: "mode", covers: "false" })
    expect(barEl()?.style).toMatchObject({ left: "308px", top: "972px", width: "474px", height: "44px", fontFamily: "monospace" })
  })

  it("follows the toolbar when it moves", () => {
    bar.render({ kind: "mode", text: "x" })
    part('[data-slot="composer-controls"]').getBoundingClientRect = rect(150, 1012, 630, 44)
    window.dispatchEvent(new Event("resize"))
    expect(barEl()?.style.top).toBe("1012px")
  })

  it("draws the command line with a block caret on the unit under it", () => {
    bar.render({ kind: "line", before: ":s/", at: "f", after: "oo" })
    expect(barEl()?.textContent).toBe(":s/foo")
    expect(barEl()?.querySelector(`.${BAR_CLASS}-caret`)?.textContent).toBe("f")
  })

  it("keeps a blank block caret after the end of the line", () => {
    bar.render({ kind: "line", before: ":ab", at: "", after: "" })
    expect(barEl()?.querySelector(`.${BAR_CLASS}-caret`)?.textContent).toBe(" ")
  })

  it("shows a message without a caret", () => {
    bar.render({ kind: "message", text: "Pattern not found: x" })
    expect(barEl()?.dataset.kind).toBe("message")
    expect(barEl()?.querySelector(`.${BAR_CLASS}-caret`)).toBeNull()
  })

  it("hides the mode but not a message when the free room runs out", () => {
    part("#last").getBoundingClientRect = rect(700, 980, 80, 28)
    bar.render({ kind: "mode", text: "-- NORMAL --" })
    expect(barEl()?.hidden).toBe(true)
    bar.render({ kind: "message", text: "x" })
    expect(barEl()?.hidden).toBe(false)
    expect(barEl()?.dataset.covers).toBe("true")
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
