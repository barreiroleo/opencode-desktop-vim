import { planRange, type Model } from "./offsets"

type Box = Pick<DOMRect, "top" | "bottom">

const scrolls = (el: Element, win: Window) =>
  /^(auto|scroll)$/.test(win.getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight

/**
 * The element that scrolls the editor's text. The editor grows with its content and an ancestor scrolls it
 * (`composer-scroll`, or `composer-content` while history is previewed), so the editor's own box is not what shows.
 * Without an overflowing ancestor every line is visible and the editor itself is the viewport.
 */
export function scrollViewport(editor: HTMLElement, win: Window): HTMLElement {
  for (let el: HTMLElement | null = editor; el && el !== win.document.body; el = el.parentElement) {
    if (scrolls(el, win)) return el
  }
  return editor
}

/** Scrolls `viewport` the least that brings `box` inside it, clear of its scroll padding like a native reveal. */
export function reveal(viewport: HTMLElement, box: Box, win: Window) {
  const bounds = viewport.getBoundingClientRect()
  const style = win.getComputedStyle(viewport)
  const top = bounds.top + (parseFloat(style.scrollPaddingTop) || 0)
  const bottom = bounds.bottom - (parseFloat(style.scrollPaddingBottom) || 0)
  if (box.bottom > bottom) viewport.scrollTop += box.bottom - bottom
  else if (box.top < top) viewport.scrollTop -= top - box.top
}

/** The viewport rect of the unit at `offset`, or undefined when it has no box (an empty editor). */
export function unitRect(model: Model, offset: number, doc: Document): DOMRect | undefined {
  const { start, end } = planRange(model, offset, offset + 1)
  const range = doc.createRange()
  range.setStart(start.node, start.offset)
  range.setEnd(end.node, end.offset)
  const rect = range.getClientRects()[0] ?? range.getBoundingClientRect()
  return rect.height > 0 ? rect : undefined
}
