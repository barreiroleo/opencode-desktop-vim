import { ComposerAnchor } from "../composer-anchor"
import { lineParts, type LineView } from "../line-parts"

export const STATUS_BAR_CLASS = "vim-statusbar"

/**
 * A window-wide bar for the `window.bottom` slot, with the mode and, while they last, the command line and messages.
 * It shows only while a composer is on screen, so Home and Settings stay clean. The slot owns the element; the bar
 * only fills it and decides whether it shows.
 */
export class StatusBar {
  private readonly doc: Document
  private readonly anchor: ComposerAnchor
  private bar: HTMLElement | undefined
  private view: LineView | undefined

  constructor(
    win: Window = window,
    private readonly font: () => string = () => "",
  ) {
    this.doc = win.document
    this.anchor = new ComposerAnchor(win, () => this.sync())
  }

  /** The element to hand to the slot. */
  element(): HTMLElement {
    if (this.bar) return this.bar
    this.bar = this.doc.createElement("div")
    this.bar.className = STATUS_BAR_CLASS
    this.bar.setAttribute("role", "status")
    this.bar.hidden = true
    return this.bar
  }

  attach(editor: HTMLElement | undefined) {
    this.anchor.attach(editor)
  }

  render(view: LineView | undefined) {
    this.view = view
    const bar = this.bar
    if (bar && view) {
      bar.dataset.kind = view.kind
      bar.style.fontFamily = this.font()
      bar.replaceChildren(...lineParts(this.doc, STATUS_BAR_CLASS, view))
    }
    this.sync()
  }

  dispose() {
    this.anchor.dispose()
    this.bar?.remove()
    this.bar = undefined
  }

  private sync() {
    if (this.bar) this.bar.hidden = !this.view || !this.anchor.visible
  }
}
