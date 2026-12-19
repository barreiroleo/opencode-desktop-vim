import type { ComposerAction, ComposerOp, HostView, KeyResult } from "../key-result"
import { PASS } from "../key-result"
import type { HostCommand, HostEditor, Selection, Snapshot, Span } from "../ports"
import { diff16 } from "./diff16"
import { Shadow } from "./shadow"
import { UndoLedger, type Travel } from "./undo-ledger"

const ACTIONS: Partial<Record<HostCommand, ComposerAction>> = {
  submit: "submit",
  "history.previous": "historyPrev",
  "history.next": "historyNext",
  "suggestion.next": "suggestNext",
  "suggestion.previous": "suggestPrev",
}

/** Keys that only move the selection of the app's popover: they carry no caret, because the text does not change. */
const POPOVER_ACTIONS = new Set<ComposerAction>(["suggestNext", "suggestPrev", "suggestAccept"])

/** The range of the segment's starting text that edits touched, and how much longer the text became. */
interface Hull {
  lo: number
  hi: number
  delta: number
}

/** The whole range as one edit. Pills make the minimal range unsafe, because equal labels hide which pill went. */
const whole = (before: string, after: string) => (before === "" && after === "" ? undefined : { start: 0, stop: before.length, text: after })

export interface RecordingOptions {
  /** Called with the edits an engine makes outside a key (a clipboard read that finished), on a later microtask. */
  onDeferred?: (result: KeyResult) => void
  visibleLines?: number
}

/**
 * The HostEditor an engine drives while the host is not reachable: a JS shadow of the composer. One key is
 * `begin(view)`, the engine's calls, then `finish(consume)`, which answers with one KeyResult.
 *
 * Invariants:
 * - Edits in a run (between undos and the end of the key) merge into one `replace` over the smallest range that
 *   differs, in UTF-16 units that never split a surrogate pair. A range that touches a pill is not shrunk, so the
 *   host removes exactly the pills the engine removed.
 * - `undo()` and `redo()` flush the pending replace, then emit as many native steps as the UndoLedger says, so a
 *   change and the text typed after it go back together. The shadow takes the state the ledger recorded.
 * - The engine's text typing is never recorded here. Printable keys in insert mode pass, the host types them, and
 *   the next `begin` sees the new text.
 */
export class RecordingHost implements HostEditor {
  readonly groupsUndoByDepth = true
  private readonly shadow = new Shadow()
  private readonly ledger = new UndoLedger()
  private view: HostView | undefined
  private open = false
  private ops: ComposerOp[] = []
  private hull: Hull | undefined
  private base = ""
  private baseHasPills = false
  private action: ComposerAction | undefined
  private replaced = false
  private stale = false
  private startDepth = 0
  private lastText = ""
  private nativeSelection: Selection | undefined

  constructor(private readonly options: RecordingOptions = {}) {}

  /** The host's text before the key. A change from what the last key left means someone else edited it. */
  begin(view: HostView) {
    const external = view.text !== this.lastText
    this.view = view
    this.open = false
    const { anchor, focus } = view.selection
    this.shadow.load({ text: view.text, caret: focus, pills: view.pills })
    this.ledger.begin(view.undoDepth, this.shadow.state(), external)
    this.startDepth = view.undoDepth
    this.nativeSelection = anchor === focus ? undefined : this.shadow.selection(anchor, focus)
    this.openSegment()
  }

  /** The text and caret (real offsets) the shadow holds now. */
  position(): { text: string; caret: number } {
    return { text: this.shadow.real, caret: this.shadow.caretOffset }
  }

  /** Whether the key replaced text, flushed or not (undo and redo do not count). */
  get edited(): boolean {
    return this.replaced || this.hull !== undefined
  }

  /**
   * Unit spans as real `[start, end)` ranges in UTF-16, empty ones dropped. A unit is a whole grapheme or pill, so a
   * range never cuts a surrogate pair or a pill. Meaningful only while the key has not changed the text.
   */
  realRanges(spans: readonly Span[]): Span[] {
    const ranges = spans.map(([from, to]) => this.shadow.range(from, to))
    return ranges.filter(([start, end]) => end > start)
  }

  /** The key started a change, or an insert session: one `u` goes back to where it began. */
  markChange() {
    this.ledger.markChange(this.startDepth)
  }

  /** `visual` is the selection to paint in a visual mode, in units. A key that changed the text never carries one. */
  finish(consume: boolean, visual?: Selection): KeyResult {
    this.flush()
    const changed = this.ops.length > 0 || this.action !== undefined
    const result: KeyResult = consume || changed ? this.result(visual) : PASS
    this.view = undefined
    this.closeSegment()
    return result
  }

  // ---- HostEditor ----
  snapshot(): Snapshot {
    return this.shadow.snapshot()
  }

  selection(): Selection | undefined {
    return this.nativeSelection
  }

  replace(from: number, to: number, text: string) {
    this.openSegment()
    const [start, stop] = this.shadow.range(from, to)
    const inserted = this.shadow.decode(text)
    this.widen(start, stop, inserted.length - (stop - start))
    this.shadow.splice(start, stop, inserted)
  }

  setCursor(offset: number) {
    this.openSegment()
    this.shadow.setCaret(offset)
  }

  /** A real line break, which is a plain replace here so the shadow stays exact. */
  lineBreak() {
    const caret = this.shadow.caretOffset
    this.openSegment()
    this.widen(caret, caret, 1)
    this.shadow.splice(caret, caret, "\n")
  }

  undo(): boolean {
    this.flush()
    return this.travel(this.ledger.undo(), "undo")
  }

  redo(): boolean {
    this.flush()
    return this.travel(this.ledger.redo(), "redo")
  }

  dispatch(cmd: HostCommand) {
    this.action ??= ACTIONS[cmd]
  }

  status() {
    return { composing: this.view?.composing ?? false, popoverOpen: this.view?.popoverOpen ?? false }
  }

  visibleLines(): number {
    return this.options.visibleLines ?? 10
  }

  encode(text: string): string {
    return this.shadow.encode(text)
  }

  decode(text: string): string {
    return this.shadow.decode(text)
  }

  // ---- segments ----
  /** Edits outside a key start a segment of their own, delivered on a microtask. */
  private openSegment() {
    if (this.open) return
    this.open = true
    this.base = this.shadow.real
    this.baseHasPills = this.shadow.state().pills.length > 0
    this.ops = []
    this.action = undefined
    this.replaced = false
    this.stale = false
    if (!this.view) void Promise.resolve().then(() => this.deliver())
  }

  private closeSegment() {
    this.open = false
    this.hull = undefined
    this.lastText = this.shadow.real
  }

  private deliver() {
    if (this.view || !this.open) return
    this.flush()
    const result = this.result()
    this.closeSegment()
    if (result.ops.length || result.action) this.options.onDeferred?.(result)
  }

  private result(visual?: Selection): KeyResult {
    if (this.action && POPOVER_ACTIONS.has(this.action) && this.ops.length === 0) return { consume: true, ops: [], action: this.action }
    const caret = this.shadow.caretOffset
    const result: KeyResult = { consume: true, ops: this.ops, reveal: true }
    if (!this.stale) result.selection = visual && this.ops.length === 0 ? this.shadow.realSelection(visual) : { anchor: caret, focus: caret }
    if (this.action) result.action = this.action
    return result
  }

  private widen(start: number, stop: number, delta: number) {
    const hull = this.hull
    if (!hull) {
      this.hull = { lo: start, hi: stop, delta }
      return
    }
    const delta2 = hull.delta + delta
    const end = Math.max(hull.hi + hull.delta, stop)
    this.hull = { lo: Math.min(hull.lo, start), hi: end + delta - delta2, delta: delta2 }
  }

  /** Turns the edits so far into one replace op, and starts the next run from the shadow. */
  private flush() {
    const hull = this.hull
    if (!hull) return
    this.hull = undefined
    const before = this.base.slice(hull.lo, hull.hi)
    const after = this.shadow.real.slice(hull.lo, hull.hi + hull.delta)
    const edit = this.baseHasPills ? whole(before, after) : diff16(before, after)
    this.base = this.shadow.real
    this.baseHasPills = this.shadow.state().pills.length > 0
    if (!edit) return
    this.ops.push({ kind: "replace", start: hull.lo + edit.start, stop: hull.lo + edit.stop, text: edit.text })
    this.ledger.stepped(this.shadow.state())
    this.replaced = true
  }

  private travel(travel: Travel | undefined, kind: "undo" | "redo"): boolean {
    if (!travel) return false
    for (let i = 0; i < travel.steps; i++) this.ops.push({ kind })
    if (travel.state) {
      this.shadow.load(travel.state)
      this.base = travel.state.text
      this.baseHasPills = travel.state.pills.length > 0
    } else this.stale = true
    return true
  }
}
