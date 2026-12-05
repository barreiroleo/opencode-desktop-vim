import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { ModeIndicator, STRIPE_CLASS, TEXT_CLASS, placeMode } from "./mode-dom"

const rect = (left: number, top: number, width: number, height: number) => () => ({ left, top, right: left + width, width, height, x: left, y: top, bottom: top + height }) as DOMRect

describe("placeMode", () => {
  const actions = { left: 790, right: 820 }

  it("ends next to the send button and grows leftwards", () => {
    expect(placeMode(300, actions, 830, 100)).toBe(682)
    expect(placeMode(300, actions, 830, 200)).toBe(582)
  })

  it("is hidden when it would touch the last visible control", () => {
    expect(placeMode(600, actions, 830, 200)).toBeUndefined()
    expect(placeMode(500, actions, 830, 200)).toBe(582)
  })

  it("ends at the composer's edge without a send button", () => {
    expect(placeMode(300, undefined, 830, 100)).toBe(722)
  })
})

let editor: HTMLElement
let indicator: ModeIndicator

const stripe = () => document.querySelector<HTMLElement>(`.${STRIPE_CLASS}`)
const text = () => document.querySelector<HTMLElement>(`.${TEXT_CLASS}`)
const part = (selector: string) => document.querySelector<HTMLElement>(selector)!

beforeEach(() => {
  document.body.innerHTML =
    '<form data-component="composer"><div id="e"></div><div data-slot="composer-controls"><div><div id="build"><button></button></div><div id="variant"><button></button></div></div></div><div data-slot="composer-actions"></div></form>'
  editor = document.getElementById("e")!
  part('[data-component="composer"]').getBoundingClientRect = rect(100, 928, 730, 88)
  part('[data-slot="composer-controls"]').getBoundingClientRect = rect(150, 972, 630, 44)
  part("#build").getBoundingClientRect = rect(150, 980, 80, 28)
  part("#variant").getBoundingClientRect = rect(240, 980, 80, 28)
  part('[data-slot="composer-actions"]').getBoundingClientRect = rect(790, 980, 30, 28)
  indicator = new ModeIndicator(window, () => "monospace")
  indicator.attach(editor)
  // happy-dom has no layout, so the text's width is set by hand.
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get: () => 100 })
})

afterEach(() => {
  indicator.dispose()
  Reflect.deleteProperty(HTMLElement.prototype, "offsetWidth")
})

describe("ModeIndicator", () => {
  it("draws a stripe over the composer and the text at the end of the toolbar", () => {
    indicator.render({ tone: "insert", text: "-- INSERT --" })
    expect(stripe()?.dataset.tone).toBe("insert")
    expect(stripe()?.style).toMatchObject({ left: "100px", top: "928px", width: "730px", height: "88px" })
    expect(text()?.textContent).toBe("-- INSERT --")
    expect(text()?.style).toMatchObject({ left: "682px", top: "972px", height: "44px", fontFamily: "monospace" })
  })

  it("ignores the variant control while it is invisible, and gives way once it shows", () => {
    part("#variant button").style.opacity = "0"
    part("#variant").getBoundingClientRect = rect(600, 980, 160, 28)
    indicator.render({ tone: "normal", text: "-- NORMAL --" })
    expect(text()?.hidden).toBe(false)
    part("#variant button").style.opacity = ""
    window.dispatchEvent(new Event("resize"))
    expect(text()?.hidden).toBe(true)
    expect(stripe()?.hidden).toBe(false)
  })

  it("follows the toolbar when the prompt grows", () => {
    indicator.render({ tone: "normal", text: "x" })
    part('[data-slot="composer-controls"]').getBoundingClientRect = rect(150, 1012, 630, 44)
    window.dispatchEvent(new Event("resize"))
    expect(text()?.style.top).toBe("1012px")
  })

  it("draws only the parts that are asked for", () => {
    indicator.dispose()
    indicator = new ModeIndicator(window, () => "monospace", { text: true, border: false })
    indicator.attach(editor)
    indicator.render({ tone: "insert", text: "x" })
    expect([stripe(), text()?.textContent]).toEqual([null, "x"])
    indicator.dispose()
    indicator = new ModeIndicator(window, () => "monospace", { text: false, border: true })
    indicator.attach(editor)
    indicator.render({ tone: "insert", text: "x" })
    expect([stripe()?.hidden, text()]).toEqual([false, null])
  })

  it("retones both elements", () => {
    indicator.render({ tone: "insert", text: "x" })
    indicator.render({ tone: "visual", text: "y" })
    expect([stripe()?.dataset.tone, text()?.dataset.tone]).toEqual(["visual", "visual"])
  })

  it("hides when there is nothing to show or the editor detaches", () => {
    indicator.render({ tone: "normal", text: "x" })
    indicator.render(undefined)
    expect([stripe()?.hidden, text()?.hidden]).toEqual([true, true])
    indicator.render({ tone: "normal", text: "x" })
    indicator.attach(undefined)
    expect([stripe()?.hidden, text()?.hidden]).toEqual([true, true])
  })

  it("leaves nothing behind once disposed", () => {
    indicator.render({ tone: "normal", text: "x" })
    indicator.dispose()
    expect([stripe(), text()]).toEqual([null, null])
  })
})
