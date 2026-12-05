import type { BarView } from "./status-view"

export const BAR_CLASS = "vim-status"
const COMPOSER = '[data-component="composer"]'
const CONTROLS = '[data-slot="composer-controls"]'
const ACTIONS = '[data-slot="composer-actions"]'
const GAP = 8
/** Less free room than this in the toolbar and the mode is dropped. */
const MIN_MODE_WIDTH = 120
/** A command line or message wants more room than the mode, and covers the toolbar controls when there is less. */
const MIN_LINE_WIDTH = 240
/** Not even covering the controls shows a line when it leaves less than this. */
const MIN_WIDTH = 48
const BLANK = " "

type Box = Pick<DOMRect, "left" | "right" | "top" | "height">

export interface Placement {
  left: number
  top: number
  width: number
  height: number
  /** The line covers the toolbar controls instead of sitting in the free room beside them. */
  covers: boolean
}

/**
 * The toolbar row of the composer is the status line: its free room, between the last control and the send button.
 * A command line or message that does not fit there takes the whole row, over the controls, until it goes away.
 * Returns undefined when not even that leaves room.
 */
export function placeStatus(controls: Box, lastControl: Box | undefined, actions: Box | undefined, composerRight: number, urgent: boolean): Placement | undefined {
  const right = (actions ? actions.left : composerRight) - GAP
  const free = (lastControl ? Math.max(lastControl.right, controls.left) : controls.left) + GAP
  const place = (left: number, covers: boolean) => ({ left, top: controls.top, width: right - left, height: controls.height, covers })
  if (right - free >= (urgent ? MIN_LINE_WIDTH : MIN_MODE_WIDTH)) return place(free, false)
  return urgent && right - controls.left >= MIN_WIDTH ? place(controls.left, true) : undefined
}

/**
 * The Vim status line, a fixed element laid over the toolbar row of the composer. It is measured from the app's
 * elements, so their DOM is never touched. Fixed positioning is also what the block caret uses.
 */
export class StatusBar {
  private readonly doc: Document
  private editor: HTMLElement | undefined
  private bar: HTMLElement | undefined
  private view: BarView | undefined
  private observer: ResizeObserver | undefined
  private readonly reposition = () => this.view && this.place()

  constructor(
    private readonly win: Window = window,
    private readonly font: () => string = () => "",
  ) {
    this.doc = win.document
    win.addEventListener("resize", this.reposition)
    // Capture, so scrolling any ancestor of the composer is seen.
    win.addEventListener("scroll", this.reposition, true)
  }

  attach(editor: HTMLElement | undefined) {
    if (editor === this.editor) return
    this.editor = editor
    this.observe()
    if (!editor) this.render(undefined)
    else this.place()
  }

  render(view: BarView | undefined) {
    this.view = view
    if (!view) return void this.hide()
    const bar = this.element()
    bar.dataset.kind = view.kind
    bar.style.fontFamily = this.font()
    bar.replaceChildren(...this.parts(view))
    this.place()
  }

  dispose() {
    this.win.removeEventListener("resize", this.reposition)
    this.win.removeEventListener("scroll", this.reposition, true)
    this.observer?.disconnect()
    this.bar?.remove()
    this.bar = undefined
  }

  private parts(view: BarView): HTMLElement[] {
    if (view.kind !== "line") return [this.span("text", view.text)]
    return [this.span("text", view.before), this.span("caret", view.at || BLANK), this.span("text", view.after)]
  }

  private span(kind: "text" | "caret", text: string): HTMLElement {
    const el = this.doc.createElement("span")
    el.className = `${BAR_CLASS}-${kind}`
    el.textContent = text
    return el
  }

  private hide() {
    if (this.bar) this.bar.hidden = true
  }

  private element(): HTMLElement {
    if (this.bar) return this.bar
    this.bar = this.doc.createElement("div")
    this.bar.className = BAR_CLASS
    this.bar.setAttribute("role", "status")
    this.doc.body.append(this.bar)
    return this.bar
  }

  /** The toolbar changes size with the window, the prompt height and the controls shown, none of which fire a resize. */
  private observe() {
    this.observer?.disconnect()
    const composer = this.editor?.closest<HTMLElement>(COMPOSER)
    if (!composer || typeof ResizeObserver === "undefined") return
    this.observer ??= new ResizeObserver(this.reposition)
    const controls = composer.querySelector<HTMLElement>(CONTROLS)
    for (const el of [composer, controls, controls?.firstElementChild]) if (el) this.observer.observe(el)
  }

  private place() {
    const composer = this.editor?.closest<HTMLElement>(COMPOSER)
    const controls = composer?.querySelector<HTMLElement>(CONTROLS)
    if (!composer || !controls || !this.bar || !this.view) return this.hide()
    const last = controls.firstElementChild?.lastElementChild
    const actions = composer.querySelector<HTMLElement>(ACTIONS)
    const spot = placeStatus(
      controls.getBoundingClientRect(),
      last?.getBoundingClientRect(),
      actions?.getBoundingClientRect(),
      composer.getBoundingClientRect().right,
      this.view.kind !== "mode",
    )
    if (!spot) return this.hide()
    this.bar.hidden = false
    this.bar.dataset.covers = String(spot.covers)
    // The composer's own background, as the theme's variable for it is not exposed.
    this.bar.style.background = spot.covers ? this.win.getComputedStyle(composer).backgroundColor : ""
    Object.assign(this.bar.style, { left: `${spot.left}px`, top: `${spot.top}px`, width: `${spot.width}px`, height: `${spot.height}px` })
  }
}
