import { InsertChords } from "./insert-chords"
import { ESCAPE, NEWEST_CHANGE, OLDEST_CHANGE, isChord, isCommandKey, normalize, plain, selectAsVisual } from "./guard-keys"
import { OneShotFlow } from "./one-shot-flow"
import { UndoTracker } from "./undo-tracker"
import { isScrollChord, moveLines, pageMove } from "./page-scroll"
import type { Clipboard, CommandLineView, HostEditor, Key, Mode, Selection, Snapshot, Span, VimEngine } from "./ports"
import { Showcmd } from "./showcmd"
import type { Feedback } from "./status"
import { UnsupportedFilter, type Verdict } from "./unsupported"

export interface GuardDeps {
  inner: VimEngine
  clipboard?: Clipboard
  feedback?: Feedback
}

const SILENT: Feedback = { message: () => undefined, keys: () => undefined, oneShot: () => undefined, notice: () => undefined, commandLine: () => undefined }
const NO_CLIPBOARD: Clipboard = { read: async () => "", write: async () => undefined }

/**
 * Wraps any engine with the behaviour that does not depend on it: key sequences the engine does not implement are
 * consumed whole, so they never type text or submit the prompt, and insert-mode chords edit through the host.
 */
export class GuardedEngine implements VimEngine {
  private readonly filter = new UnsupportedFilter()
  private readonly chords: InsertChords
  private readonly oneShot: OneShotFlow
  private readonly inner: VimEngine
  private readonly showcmd = new Showcmd()
  private readonly undos = new UndoTracker()
  private readonly feedback: Feedback

  constructor(deps: GuardDeps) {
    this.inner = deps.inner
    this.oneShot = new OneShotFlow(deps.inner, () => this.pending())
    this.feedback = deps.feedback ?? SILENT
    this.chords = new InsertChords({
      clipboard: deps.clipboard ?? NO_CLIPBOARD,
      register: (name) => this.inner.register?.(name),
      notify: (message) => this.feedback.message(message),
    })
  }

  mode(): Mode {
    return this.inner.mode()
  }

  pending(): boolean {
    return this.inner.pending() || this.filter.busy || this.chords.waiting
  }

  register(name: string): string | undefined {
    return this.inner.register?.(name)
  }

  select(selection: Selection, host: HostEditor): void {
    this.clear()
    selectAsVisual(this.inner, selection, host)
  }

  visualSelection(): Selection | undefined {
    return this.inner.visualSelection?.()
  }

  overwriting(): boolean {
    return this.inner.overwriting?.() ?? false
  }

  blockSpans(): readonly Span[] {
    return this.inner.blockSpans?.() ?? []
  }

  yankedSpans(): readonly Span[] {
    return this.inner.yankedSpans?.() ?? []
  }

  searchSpans(): readonly Span[] {
    return this.inner.searchSpans?.() ?? []
  }

  /** The command line the engine is running, for display. */
  commandLine(): CommandLineView | undefined {
    return this.inner.commandLine?.()
  }

  handleKey(raw: Key, host: HostEditor): { consumed: boolean } {
    const key = normalize(raw)
    const result = this.inner.mode() === "insert" ? this.insert(key, host) : this.normal(key, host)
    this.feedback.oneShot(this.oneShot.active)
    this.feedback.notice(this.inner.notice?.() ?? "")
    return result
  }

  focus(host: HostEditor): void {
    this.clear()
    this.inner.focus(host)
  }

  suspend(): void {
    this.clear()
    this.inner.suspend()
  }

  reset(): void {
    this.clear()
    this.inner.reset()
    this.feedback.notice("")
  }

  private clear() {
    this.filter.clear()
    this.chords.cancel()
    this.oneShot.cancel()
    this.showcmd.clear()
    this.feedback.keys("")
    this.feedback.commandLine(undefined)
    this.feedback.oneShot(false)
  }

  private insert(key: Key, host: HostEditor): { consumed: boolean } {
    this.showcmd.clear()
    const result = this.insertKey(key, host)
    if (this.inner.mode() !== "insert") this.undos.afterInsertKey(host.snapshot().text)
    this.feedback.keys(this.chords.waiting ? "^R" : "")
    return result
  }

  private insertKey(key: Key, host: HostEditor): { consumed: boolean } {
    if (this.chords.handle(key, host)) return { consumed: true }
    if (key.ctrl && key.key.toLowerCase() === "o" && !key.shift) return this.oneShot.start(host)
    return this.inner.handleKey(key, host)
  }

  private normal(key: Key, host: HostEditor): { consumed: boolean } {
    if (this.oneShot.active && this.oneShot.ends(key)) return this.oneShot.finish(host)
    const result = this.watched(key, host)
    return this.oneShot.active ? this.oneShot.afterKey(key, host, result) : result
  }

  /** Runs a command key and tells the user about what it did not do: pending keys, and undo without a change. */
  private watched(key: Key, host: HostEditor): { consumed: boolean } {
    const undo = this.undoKind(key)
    const before = host.snapshot()
    const result = this.command(key, host)
    if (undo) this.afterUndo(undo, before, host)
    else this.undos.afterCommand(before, host.snapshot(), this.inner.mode() === "insert")
    this.showcmd.add(key)
    if (!this.pending()) this.showcmd.clear()
    const line = this.commandLine()
    this.feedback.commandLine(line)
    this.feedback.keys(line ? "" : this.showcmd.text())
    return result
  }

  /** An undo that changed nothing says so. One that did puts the caret at the start of the change, like Vim. */
  private afterUndo(kind: "u" | "r", before: Snapshot, host: HostEditor) {
    const now = host.snapshot()
    const landing = this.undos.landing(kind, before, now)
    if (landing === undefined) return this.feedback.message(kind === "u" ? OLDEST_CHANGE : NEWEST_CHANGE)
    if (landing === now.cursor) return
    host.setCursor(landing)
    this.inner.focus(host)
  }

  /** `u` or Ctrl-R as a whole command, possibly after a count. */
  private undoKind(key: Key): "u" | "r" | undefined {
    if (this.inner.mode() !== "normal" || this.filter.busy || !this.showcmd.countOnly) return undefined
    if (key.ctrl) return key.key.toLowerCase() === "r" && !key.alt && !key.meta ? "r" : undefined
    return key.key === "u" && !key.alt && !key.meta ? "u" : undefined
  }

  private command(key: Key, host: HostEditor): { consumed: boolean } {
    // A command line the engine runs takes every key as text, so none of them is a command here.
    if (this.inner.commandLine?.()) return this.forward(key, host)
    if (isScrollChord(key)) return this.scroll(key, host)
    if (isChord(key) || !isCommandKey(key)) return this.passing(key, host)
    const verdict = this.filter.feed(key, this.inner.mode())
    if (verdict.kind === "submit") return this.submit(host)
    if (verdict.kind === "discard") return this.discard(verdict, host)
    return this.forward(key, host)
  }

  /** Chords, modifiers and named keys are no part of a command, but while a swallow goes on nothing reaches the engine. */
  private passing(key: Key, host: HostEditor): { consumed: boolean } {
    if (this.filter.busy) return { consumed: true }
    return this.forward(key, host)
  }

  /** Ctrl-D/U/F/B move the caret by lines of the prompt. Pending operators and counts are dropped, like Vim does. */
  private scroll(key: Key, host: HostEditor): { consumed: boolean } {
    if (this.filter.busy) return { consumed: true }
    if (this.inner.pending()) this.inner.handleKey(ESCAPE, host)
    const move = pageMove(key.key.toLowerCase(), host.visibleLines())
    if (move === "none") return { consumed: true }
    const { text, cursor } = host.snapshot()
    host.setCursor(moveLines(text, cursor, move.lines))
    this.inner.focus(host)
    return { consumed: true }
  }

  private forward(key: Key, host: HostEditor): { consumed: boolean } {
    const result = this.inner.handleKey(key, host)
    if (!this.inner.pending()) this.filter.reset()
    return result
  }

  private submit(host: HostEditor): { consumed: boolean } {
    host.dispatch("submit")
    return { consumed: true }
  }

  private discard(verdict: Extract<Verdict, { kind: "discard" }>, host: HostEditor): { consumed: boolean } {
    if (verdict.cancel && this.inner.pending()) this.inner.handleKey(ESCAPE, host)
    if (verdict.message) this.feedback.message(verdict.message)
    return { consumed: true }
  }
}
