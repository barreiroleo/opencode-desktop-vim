import type { BarView } from "./bar-view"

export const BAR_CLASS = "vim-cmdline"
const COMPOSER = '[data-component="composer"]'
const DOCK = '[data-component="session-composer-dock"]'
const PILLS = '[data-component="session-plugin-pills"]'
/** The pill row sits this far above the composer, and the bar takes its height. */
const ROW_OFFSET = 42
const ROW_HEIGHT = 32
const GAP = 8
const BLANK = "\u00a0"

/**
 * The Vim command line as a fixed bar in the pill row above the composer, right of the mode pill. It is anchored to
 * the composer by measuring, so the app's DOM is never touched. Fixed positioning is also what the block caret uses.
 */
export class CommandLineBar {
  private readonly doc: Document
  private editor: HTMLElement | undefined
  private bar: HTMLElement | undefined
  private view: BarView | undefined
  private readonly reposition = () => this.view && this.place()

  constructor(
    private readonly win: Window = window,
    private readonly font: () => string = () => "",
  ) {
    this.doc = win.document
    win.addEventListener("resize", this.reposition)
  }

  attach(editor: HTMLElement | undefined) {
    if (editor === this.editor) return
    this.editor = editor
    if (!editor) this.render(undefined)
    else this.place()
  }

  render(view: BarView | undefined) {
    this.view = view
    if (!view) return void this.hide()
    const bar = this.element()
    bar.hidden = false
    bar.dataset.kind = view.kind
    bar.style.fontFamily = this.font()
    bar.replaceChildren(...this.parts(view))
    this.place()
  }

  dispose() {
    this.win.removeEventListener("resize", this.reposition)
    this.bar?.remove()
    this.bar = undefined
  }

  private parts(view: BarView): HTMLElement[] {
    if (view.kind === "message") return [this.span("text", view.text)]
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

  /** Over the pill row: right of the pills when there are any, up to the composer's right edge. */
  private place() {
    const composer = this.editor?.closest<HTMLElement>(COMPOSER)
    if (!composer || !this.bar) return this.hide()
    const box = composer.getBoundingClientRect()
    const pills = composer.closest(DOCK)?.querySelector<HTMLElement>(PILLS)?.getBoundingClientRect()
    const left = pills && pills.width > 0 ? pills.right + GAP : box.left
    Object.assign(this.bar.style, { left: `${left}px`, top: `${box.top - ROW_OFFSET}px`, width: `${Math.max(0, box.right - left)}px`, height: `${ROW_HEIGHT}px` })
  }
}
