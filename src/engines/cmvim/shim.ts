import { indentLine, indentSelection } from "./indent"
import { MiniEventTarget } from "./event-target"
import { Markers, shiftOffset } from "./markers"
import { Pos, copyPos } from "./pos"
import { searchCursor } from "./search"
import { ShimSelection, ordered } from "./shim-selection"

export type { Range } from "./shim-selection"

/** What the shim needs from the engine: history, prompts and messages live on the host side. */
export interface ShimHooks {
  undo(): void
  redo(): void
  /** The core hands over a CM5 DOM template. `any` because the shim only duck-types it. */
  openDialog(template: any, callback: ((value?: string) => void) | undefined, options: any): (value?: string) => void
  notify(message: string): void
}

/**
 * A single-buffer CodeMirror 5 editor over plain text, just enough for the vim core.
 * Display geometry is a monospace grid of one cell per character and one row per line.
 */
export class CmShim extends ShimSelection {
  marks: Record<string, any> = {}
  $mid = 0
  options: Record<string, any> = { tabSize: 2, firstLineNumber: 1, textwidth: 80, indentUnit: 2 }
  cm6 = null
  $lastChangeEndOffset = 0
  $lineHandleChanges: any = undefined
  readonly markers = new Markers()
  /** The core listens for key events on it, which the engine feeds by hand. */
  readonly input = new MiniEventTarget() as any
  private lastEditEnd = new Pos(0, 0)

  constructor(readonly hooks: ShimHooks) {
    super()
  }

  replaceRange(text: string, start: Pos, end?: Pos, origin?: string) {
    const a = this.indexFromPos(start)
    const b = end ? this.indexFromPos(end) : a
    const from = Math.min(a, b)
    const to = Math.max(a, b)
    const change = { from: this.posFromIndex(from), to: this.posFromIndex(to), text: text.split("\n"), removed: this.text.slice(from, to).split("\n"), origin }
    this.spliceText(from, to, text)
    this.$lastChangeEndOffset = from + text.length
    this.lastEditEnd = this.posFromIndex(from + text.length)
    this.signal("change", this, change)
    this.activity()
  }

  /** Selections and markers are held as offsets while the text changes underneath them. */
  private spliceText(from: number, to: number, text: string) {
    const map = (pos: Pos) => shiftOffset(this.indexFromPos(pos), from, to, text.length)
    const offsets = this.ranges.map((r) => [map(r.anchor), map(r.head)] as const)
    this.load(this.text.slice(0, from) + text + this.text.slice(to))
    this.ranges = offsets.map(([anchor, head]) => ({ anchor: this.posFromIndex(anchor), head: this.posFromIndex(head) }))
    this.markers.shift(from, to, text.length)
  }

  getLastEditEnd() {
    return copyPos(this.lastEditEnd)
  }

  replaceSelection(text: string) {
    this.replaceSelections([text])
  }

  /** Bottom to top, so an edit does not move the ranges still to come. */
  replaceSelections(texts: string[]) {
    for (let i = this.ranges.length - 1; i >= 0; i--) {
      const [from, to] = ordered(this.ranges[i]!)
      this.replaceRange(texts[i] ?? texts[0] ?? "", from, to)
    }
  }

  overWriteSelection(text: string) {
    this.replaceSelection(text)
  }

  // --- options and editor chrome the core calls but plain text has no use for ---
  setOption(name: string, value: any) {
    this.options[name] = value
  }

  getOption(name: string) {
    return this.options[name]
  }

  toggleOverwrite(on: boolean) {
    this.state.overwrite = on
  }

  getInputField() {
    return this.input
  }

  getWrapperElement() {
    return this.input
  }

  focus() {}
  blur() {}
  refresh() {}
  destroy() {}
  setSize() {}
  foldCode() {}
  execCommand() {}
  hardWrap() {
    return 0
  }
  getTokenTypeAt() {
    return ""
  }
  getMode() {
    return { name: "null" }
  }
  defaultTextHeight() {
    return 1
  }
  addOverlay(overlay: any) {
    return overlay
  }
  removeOverlay() {}
  moveH() {}
  scrollTo() {}
  scrollIntoView() {}

  indentMore() {
    indentSelection(this, true)
  }

  indentLess() {
    indentSelection(this, false)
  }

  indentLine(line: number, more?: boolean) {
    indentLine(this, line, more)
  }

  // --- markers and search ---
  setBookmark(pos: Pos, options?: { insertLeft: boolean }) {
    return this.markers.add((offset) => this.posFromIndex(offset), this.indexFromPos(pos), options?.insertLeft ? -1 : 1) as any
  }

  getSearchCursor(query: RegExp, pos: Pos) {
    return searchCursor(this, query, pos)
  }

  // --- prompts ---
  openDialog(template: any, callback: any, options: any) {
    return this.hooks.openDialog(template, callback, options)
  }

  openNotification(template: any) {
    this.hooks.notify(template?.textContent ?? "")
    return () => {}
  }
}
