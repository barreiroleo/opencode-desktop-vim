import { ACTIONS, CONTROLS, ComposerAnchor } from "../composer-anchor"
import type { ModeView } from "./mode-view"

export const TEXT_CLASS = "vim-mode"
export const STRIPE_CLASS = "vim-stripe"
/** Room kept between the text, the send button and the controls. */
const GAP = 8

type Edge = Pick<DOMRect, "left" | "right">

/**
 * Where the mode text goes: right-aligned, ending next to the send button, growing leftwards. Undefined when it does
 * not fit between the last visible control and the button.
 */
export function placeMode(lastVisibleRight: number, actions: Edge | undefined, composerRight: number, width: number): number | undefined {
  const right = (actions ? actions.left : composerRight) - GAP
  const left = right - width
  return left >= lastVisibleRight + GAP ? left : undefined
}

/** Which of the two parts of the indicator are drawn. */
export interface ModeParts {
  /** The text at the right end of the toolbar. */
  text: boolean
  /** The colour stripe on the composer's left edge. */
  border: boolean
}

/**
 * The mode as a colour stripe on the composer's left edge and as text at the right end of its toolbar. Both are
 * fixed elements measured from the composer, so the app's DOM is never touched.
 */
export class ModeIndicator {
  private readonly doc: Document
  private readonly anchor: ComposerAnchor
  private stripe: HTMLElement | undefined
  private text: HTMLElement | undefined
  private view: ModeView | undefined

  constructor(
    private readonly win: Window = window,
    private readonly font: () => string = () => "",
    private readonly parts: ModeParts = { text: true, border: true },
  ) {
    this.doc = win.document
    this.anchor = new ComposerAnchor(win, () => this.view && this.place())
  }

  attach(editor: HTMLElement | undefined) {
    this.anchor.attach(editor)
  }

  render(view: ModeView | undefined) {
    this.view = view
    if (!view) return void this.hide()
    const { stripe, text } = this.elements()
    for (const el of [stripe, text]) if (el) el.dataset.tone = view.tone
    if (text) {
      text.style.fontFamily = this.font()
      text.textContent = view.text
    }
    this.place()
  }

  dispose() {
    this.anchor.dispose()
    this.stripe?.remove()
    this.text?.remove()
    this.stripe = this.text = undefined
  }

  private elements() {
    if (this.parts.border) this.stripe ??= this.create(STRIPE_CLASS)
    if (this.parts.text) this.text ??= this.create(TEXT_CLASS)
    return { stripe: this.stripe, text: this.text }
  }

  private create(className: string): HTMLElement {
    const el = this.doc.createElement("div")
    el.className = className
    this.doc.body.append(el)
    return el
  }

  private hide() {
    if (this.stripe) this.stripe.hidden = true
    if (this.text) this.text.hidden = true
  }

  private place() {
    const composer = this.anchor.composer
    if (!composer || !this.anchor.visible) return this.hide()
    if (this.stripe) this.placeStripe(this.stripe, composer)
    if (this.text) this.placeText(this.text, composer)
  }

  private placeStripe(stripe: HTMLElement, composer: HTMLElement) {
    const box = composer.getBoundingClientRect()
    stripe.hidden = false
    stripe.style.borderRadius = this.win.getComputedStyle(composer).borderRadius
    Object.assign(stripe.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` })
  }

  private placeText(text: HTMLElement, composer: HTMLElement) {
    const controls = composer.querySelector<HTMLElement>(CONTROLS)
    if (!controls) return void (text.hidden = true)
    text.hidden = false
    const left = placeMode(
      this.lastVisibleRight(controls),
      composer.querySelector<HTMLElement>(ACTIONS)?.getBoundingClientRect(),
      composer.getBoundingClientRect().right,
      text.offsetWidth,
    )
    text.hidden = left === undefined
    if (left === undefined) return
    const row = controls.getBoundingClientRect()
    Object.assign(text.style, { left: `${left}px`, top: `${row.top}px`, height: `${row.height}px` })
  }

  /** The right edge of the last control the user can see. The variant control is invisible until the composer is hovered. */
  private lastVisibleRight(controls: HTMLElement): number {
    const row = controls.getBoundingClientRect()
    const items = [...(controls.firstElementChild?.children ?? [])].reverse()
    const last = items.find((el) => this.visible(el))
    // A scrolled row can have controls past its edge.
    return last ? Math.min(last.getBoundingClientRect().right, row.right) : row.left
  }

  private visible(el: Element): boolean {
    const hidden = (e: Element | null) => !!e && this.win.getComputedStyle(e).opacity === "0"
    return !hidden(el) && !hidden(el.firstElementChild) && el.getBoundingClientRect().width > 0
  }
}
