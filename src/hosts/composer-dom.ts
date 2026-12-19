import type { HostCommand, HostEditor, Selection, Snapshot } from "../core/ports"
import { Codec } from "../core/codec"
import { caretPoint, offsetOfPoint, planRange, readModel, type Model, type Point } from "./offsets"
import { reveal, scrollViewport, unitRect } from "./viewport"

const SUGGESTIONS = '[data-component="composer-suggestions"]'

const KEYS: Record<HostCommand, string> = {
  submit: "Enter",
  "history.previous": "ArrowUp",
  "history.next": "ArrowDown",
  "suggestion.next": "ArrowDown",
  "suggestion.previous": "ArrowUp",
}

const synthetic = new WeakSet<Event>()

/** Whether this event was dispatched by the host adapter, so the key controller must ignore it. */
export const isSynthetic = (event: Event) => synthetic.has(event)

let hostEdits = 0

/** Whether the host adapter is editing right now, so its own input events must not be taken for the user's typing. */
export const isHostEditing = () => hostEdits > 0

const escapeHtml = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

/**
 * A newline at the very end of a contenteditable is not a line the caret can enter: typed text lands before it.
 * The app's own Shift+Enter inserts a second newline there, which the browser drops once something is typed.
 */
const withLineBreakPlaceholder = (real: string, atEnd: boolean) => (atEnd && real.endsWith("\n") ? real + "\n" : real)

export class ComposerDomEditor implements HostEditor {
  private readonly codec = new Codec()
  private composing = false
  private readonly onStart = () => (this.composing = true)
  private readonly onEnd = () => (this.composing = false)

  constructor(
    private readonly editor: HTMLElement,
    private readonly doc: Document = editor.ownerDocument,
    private readonly win: Window = doc.defaultView!,
  ) {
    editor.addEventListener("compositionstart", this.onStart)
    editor.addEventListener("compositionend", this.onEnd)
  }

  dispose() {
    this.editor.removeEventListener("compositionstart", this.onStart)
    this.editor.removeEventListener("compositionend", this.onEnd)
  }

  private model(): Model {
    return readModel(this.editor, this.codec)
  }

  snapshot(): Snapshot {
    const model = this.model()
    const selection = this.win.getSelection()
    const focus = selection?.focusNode
    const cursor = focus ? offsetOfPoint(model, focus, selection.focusOffset) : undefined
    return { text: model.text, cursor: cursor ?? model.units.length }
  }

  selection(): Selection | undefined {
    const selection = this.win.getSelection()
    const { anchorNode, focusNode } = selection ?? {}
    if (!selection || selection.isCollapsed || !anchorNode || !focusNode) return undefined
    if (!this.editor.contains(anchorNode) || !this.editor.contains(focusNode)) return undefined
    const model = this.model()
    const anchor = offsetOfPoint(model, anchorNode, selection.anchorOffset)
    const head = offsetOfPoint(model, focusNode, selection.focusOffset)
    return anchor === undefined || head === undefined || anchor === head ? undefined : { anchor, head }
  }

  replace(from: number, to: number, text: string): void {
    const model = this.model()
    const { start, end } = planRange(model, from, to)
    this.select(start, end)
    hostEdits++
    try {
      this.write(from !== to, withLineBreakPlaceholder(this.codec.decode(text), to >= model.units.length))
    } finally {
      hostEdits--
    }
    this.win.getSelection()?.collapseToEnd()
  }

  private write(replacing: boolean, real: string) {
    if (real === "") {
      if (replacing) this.doc.execCommand("delete")
    } else if (real.includes("\n")) this.doc.execCommand("insertHTML", false, escapeHtml(real))
    else this.doc.execCommand("insertText", false, real)
  }

  visibleLines(): number {
    const style = this.win.getComputedStyle(this.editor)
    const lineHeight = parseFloat(style.lineHeight) || (parseFloat(style.fontSize) || 14) * 1.4
    return Math.max(1, Math.round(scrollViewport(this.editor, this.win).clientHeight / lineHeight))
  }

  encode(text: string): string {
    return this.codec.encode(text)
  }

  decode(text: string): string {
    return this.codec.decode(text)
  }

  /** Moves the caret and scrolls it into view, which a programmatic selection does not do. */
  setCursor(offset: number): void {
    const model = this.model()
    const point = caretPoint(model, offset)
    this.select(point, point)
    const rect = unitRect(model, offset, this.doc)
    if (rect) reveal(scrollViewport(this.editor, this.win), rect, this.win)
  }

  lineBreak(): void {
    this.doc.execCommand("insertLineBreak")
  }

  undo(): boolean {
    return this.history("undo")
  }

  redo(): boolean {
    return this.history("redo")
  }

  dispatch(cmd: HostCommand): void {
    const event = new KeyboardEvent("keydown", { key: KEYS[cmd], bubbles: true, cancelable: true })
    synthetic.add(event)
    this.editor.dispatchEvent(event)
  }

  status() {
    return { composing: this.composing, popoverOpen: this.doc.querySelector(SUGGESTIONS) !== null }
  }

  private history(command: "undo" | "redo"): boolean {
    const before = this.model().text
    this.doc.execCommand(command)
    return this.model().text !== before
  }

  private select(start: Point, end: Point) {
    const range = this.doc.createRange()
    range.setStart(start.node, start.offset)
    range.setEnd(end.node, end.offset)
    const selection = this.win.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
  }
}
