import { ComposerAnchor } from "../composer-anchor"
import type { BarView } from "./bar-view"

export const BAR_CLASS = "vim-cmdline"
/** The bar sits this far above the composer, and takes this height. */
const ROW_OFFSET = 42
const ROW_HEIGHT = 32
const BLANK = " "

/**
 * The Vim command line and its messages as a fixed bar above the composer, shown only while there is something to
 * say. It is anchored to the composer by measuring, so the app's DOM is never touched. Fixed positioning is also
 * what the block caret uses.
 */
export class CommandLineBar {
  private readonly doc: Document
  private readonly anchor: ComposerAnchor
  private bar: HTMLElement | undefined
  private view: BarView | undefined

  constructor(
    win: Window = window,
    private readonly font: () => string = () => "",
  ) {
    this.doc = win.document
    this.anchor = new ComposerAnchor(win, () => this.view && this.place())
  }

  attach(editor: HTMLElement | undefined) {
    this.anchor.attach(editor)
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
    this.anchor.dispose()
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

  /** Over the composer's left edge, as wide as the composer. */
  private place() {
    const composer = this.anchor.composer
    if (!composer || !this.bar) return this.hide()
    const box = composer.getBoundingClientRect()
    Object.assign(this.bar.style, { left: `${box.left}px`, top: `${box.top - ROW_OFFSET}px`, width: `${box.width}px`, height: `${ROW_HEIGHT}px` })
  }
}
