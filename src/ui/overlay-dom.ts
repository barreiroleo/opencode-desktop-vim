import type { Mode, Overlay, Span } from "../core/ports"
import { Codec } from "../hosts/codec"
import { planRange, readModel, type Model } from "../hosts/offsets"
import { blockWidth, characterWidth } from "./caret-width"

export const MODE_ATTRIBUTE = "data-vim-mode"
export const CARET_CLASS = "vim-caret"
const HIGHLIGHT_NAMES = { visual: "vim-visual", yank: "vim-yank" } as const
const FALLBACK_LINE_EM = 1.4

type HighlightKind = keyof typeof HIGHLIGHT_NAMES
type HighlightRegistry = Map<string, unknown>

/**
 * Draws the block caret as a fixed element and visual/yank spans with the CSS Custom Highlight API, so the editor's
 * own DOM is never touched. The native caret is hidden through a mode attribute that styles.css reads.
 */
export class DomOverlay implements Overlay {
  private readonly codec = new Codec()
  private readonly doc: Document
  private editor: HTMLElement | undefined
  private caretEl: HTMLElement | undefined
  private lastCaret: { mode: Mode; offset: number } | undefined
  private readonly reposition = () => this.lastCaret && this.drawCaret(this.lastCaret.mode, this.lastCaret.offset)

  constructor(private readonly win: Window = window) {
    this.doc = win.document
    win.addEventListener("scroll", this.reposition, true)
    win.addEventListener("resize", this.reposition)
  }

  attach(editor: HTMLElement | undefined) {
    if (editor === this.editor) return
    this.release()
    this.editor = editor
  }

  dispose() {
    this.release()
    this.win.removeEventListener("scroll", this.reposition, true)
    this.win.removeEventListener("resize", this.reposition)
  }

  caret(mode: Mode, offset: number) {
    this.lastCaret = { mode, offset }
    this.editor?.setAttribute(MODE_ATTRIBUTE, mode)
    this.drawCaret(mode, offset)
  }

  highlight(kind: HighlightKind, spans: readonly Span[]) {
    const registry = this.registry()
    const model = this.model()
    if (!registry || !model) return
    const ranges = spans.filter(([from, to]) => from < to).map(([from, to]) => this.domRange(model, from, to))
    if (ranges.length) registry.set(HIGHLIGHT_NAMES[kind], new Highlight(...ranges))
  }

  private domRange(model: Model, from: number, to: number): Range {
    const { start, end } = planRange(model, from, to)
    const range = this.doc.createRange()
    range.setStart(start.node, start.offset)
    range.setEnd(end.node, end.offset)
    return range
  }

  clear() {
    this.lastCaret = undefined
    this.hideCaret()
    const registry = this.registry()
    for (const name of Object.values(HIGHLIGHT_NAMES)) registry?.delete(name)
  }

  private release() {
    this.clear()
    this.editor?.removeAttribute(MODE_ATTRIBUTE)
    this.caretEl?.remove()
    this.caretEl = undefined
  }

  private registry(): HighlightRegistry | undefined {
    const css = (this.win as unknown as { CSS?: { highlights?: HighlightRegistry } }).CSS
    return css?.highlights && typeof Highlight !== "undefined" ? css.highlights : undefined
  }

  private model(): Model | undefined {
    return this.editor ? readModel(this.editor, this.codec) : undefined
  }

  private drawCaret(mode: Mode, offset: number) {
    const model = this.model()
    if (!model || mode === "insert") return this.hideCaret()
    const box = this.blockBox(model, offset)
    const el = this.caretElement()
    if (!box) return void (el.hidden = true)
    el.hidden = false
    el.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`
  }

  private hideCaret() {
    if (this.caretEl) this.caretEl.hidden = true
  }

  private caretElement(): HTMLElement {
    if (this.caretEl) return this.caretEl
    this.caretEl = this.doc.createElement("div")
    this.caretEl.className = CARET_CLASS
    this.doc.body.append(this.caretEl)
    return this.caretEl
  }

  /** The viewport box of the unit under the caret, or undefined when it is scrolled out of the editor. */
  private blockBox(model: Model, offset: number) {
    const editorRect = model.editor.getBoundingClientRect()
    const rect = this.unitRect(model, offset) ?? this.emptyRect(model.editor, editorRect)
    const style = this.win.getComputedStyle(model.editor)
    const fontSize = parseFloat(style.fontSize) || 14
    const width = blockWidth(rect.width, characterWidth(style, this.doc))
    const height = rect.height > 0 ? rect.height : parseFloat(style.lineHeight) || fontSize * FALLBACK_LINE_EM
    const hidden = editorRect.height > 0 && (rect.top < editorRect.top || rect.top + height > editorRect.bottom + 1)
    return hidden ? undefined : { left: rect.left, top: rect.top, width, height }
  }

  private unitRect(model: Model, offset: number): DOMRect | undefined {
    const range = this.domRange(model, offset, offset + 1)
    const rect = range.getClientRects()[0] ?? range.getBoundingClientRect()
    return rect.height > 0 ? rect : undefined
  }

  /** An empty editor or line has no glyph to measure, so the box sits at the editor's content corner. */
  private emptyRect(editor: HTMLElement, editorRect: DOMRect): Pick<DOMRect, "left" | "top" | "width" | "height"> {
    const style = this.win.getComputedStyle(editor)
    return {
      left: editorRect.left + (parseFloat(style.paddingLeft) || 0),
      top: editorRect.top + (parseFloat(style.paddingTop) || 0),
      width: 0,
      height: 0,
    }
  }
}
