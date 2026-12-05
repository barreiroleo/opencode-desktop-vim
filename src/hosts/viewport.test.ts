import { beforeEach, describe, expect, it } from "vitest"
import { reveal, scrollViewport } from "./viewport"

let scroller: HTMLElement
let editor: HTMLElement

const overflowing = (el: HTMLElement) => {
  Object.defineProperty(el, "scrollHeight", { value: 400 })
  Object.defineProperty(el, "clientHeight", { value: 100 })
}

beforeEach(() => {
  scroller = document.createElement("div")
  editor = document.createElement("div")
  scroller.append(editor)
  document.body.replaceChildren(scroller)
  scroller.style.overflowY = "auto"
  scroller.style.scrollPaddingTop = "16px"
  scroller.style.scrollPaddingBottom = "16px"
  scroller.getBoundingClientRect = () => ({ top: 100, bottom: 200, height: 100 }) as DOMRect
})

describe("scrollViewport", () => {
  it("is the overflowing ancestor, or the editor when nothing overflows", () => {
    expect(scrollViewport(editor, window)).toBe(editor)
    overflowing(scroller)
    expect(scrollViewport(editor, window)).toBe(scroller)
  })
})

describe("reveal", () => {
  it("scrolls the least that keeps the box clear of the scroll padding", () => {
    reveal(scroller, { top: 190, bottom: 210 }, window)
    expect(scroller.scrollTop).toBe(26)
    scroller.scrollTop = 50
    reveal(scroller, { top: 104, bottom: 124 }, window)
    expect(scroller.scrollTop).toBe(38)
    reveal(scroller, { top: 150, bottom: 170 }, window)
    expect(scroller.scrollTop).toBe(38)
  })
})
