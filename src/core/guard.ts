import { InsertChords } from "./insert-chords"
import { OneShot } from "./one-shot"
import { UndoTracker } from "./undo-tracker"
import { isScrollChord, moveLines, pageMove } from "./page-scroll"
import type { Clipboard, CommandLineView, Feature, HostEditor, Key, Mode, Selection, Snapshot, VimEngine } from "./ports"
import { visualEnds } from "./selection"
import { Showcmd } from "./showcmd"
import type { Feedback } from "./status"
import { UnsupportedFilter, type Verdict } from "./unsupported"

export interface GuardDeps {
  inner: VimEngine
  clipboard?: Clipboard
  feedback?: Feedback
}

const ESCAPE: Key = { key: "Escape", ctrl: false, alt: false, meta: false, shift: false }
const plain = (key: string): Key => ({ ...ESCAPE, key })

/** Ctrl-[ is Esc. */
const normalize = (key: Key): Key => (key.ctrl && key.key === "[" ? ESCAPE : key)

/** Shift alone does not make a chord. */
const isChord = (key: Key) => key.ctrl || key.alt || key.meta

const COMMAND_NAMES = new Set(["Enter", "Escape", "Backspace"])

/** A character or one of the few named keys that take part in a Vim command. Modifiers and F-keys do not. */
const isCommandKey = (key: Key) => COMMAND_NAMES.has(key.key) || [...key.key].length === 1

export const OLDEST_CHANGE = "Already at oldest change"
export const NEWEST_CHANGE = "Already at newest change"

const SILENT: Feedback = { message: () => undefined, keys: () => undefined, oneShot: () => undefined, commandLine: () => undefined }
const NO_CLIPBOARD: Clipboard = { read: async () => "", write: async () => undefined }

/**
 * Wraps any engine with the behaviour that does not depend on it: key sequences the engine does not implement are
 * consumed whole, so they never type text or submit the prompt, and insert-mode chords edit through the host.
 */
export class GuardedEngine implements VimEngine {
  private readonly filter = new UnsupportedFilter((feature) => this.can(feature))
  private readonly chords: InsertChords
  private readonly oneShot = new OneShot()
  private readonly inner: VimEngine
  private readonly showcmd = new Showcmd()
  private readonly undos = new UndoTracker()
  private readonly feedback: Feedback

  constructor(deps: GuardDeps) {
    this.inner = deps.inner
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

  /** A mouse selection becomes a visual selection, with the caret on the end the user dragged to. */
  select(selection: Selection, host: HostEditor): void {
    this.clear()
    const { text } = host.snapshot()
    const { anchor, head } = visualEnds(text, selection)
    if (this.inner.mode() !== "normal" || this.inner.pending()) this.inner.handleKey(ESCAPE, host)
    host.setCursor(anchor)
    this.inner.focus(host)
    this.inner.handleKey(plain("v"), host)
    host.setCursor(head)
    this.inner.focus(host)
  }

  /** The command line being swallowed or run by the engine, for display. */
  commandLine(): CommandLineView | undefined {
    const swallowed = this.filter.commandLine
    if (swallowed) return { prefix: swallowed.slice(0, 1), value: swallowed.slice(1), cursor: swallowed.length - 1 }
    return this.inner.commandLine?.()
  }

  private can(feature: Feature): boolean {
    return this.inner.supports?.(feature) ?? false
  }

  handleKey(raw: Key, host: HostEditor): { consumed: boolean } {
    const key = normalize(raw)
    const result = this.inner.mode() === "insert" ? this.insert(key, host) : this.normal(key, host)
    this.feedback.oneShot(this.oneShot.active)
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
    if (key.ctrl && key.key.toLowerCase() === "o" && !key.shift) return this.startOneShot(host)
    return this.inner.handleKey(key, host)
  }

  private normal(key: Key, host: HostEditor): { consumed: boolean } {
    if (this.oneShot.active && this.endsOneShot(key)) return this.finishOneShot(host)
    const result = this.watched(key, host)
    return this.oneShot.active ? this.afterOneShotKey(key, host, result) : result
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

  private discard(verdict: Extract<Verdict, { kind: "discard" }>, host: HostEditor): { consumed: boolean } {
    if (verdict.cancel && this.inner.pending()) this.inner.handleKey(ESCAPE, host)
    if (verdict.message) this.feedback.message(verdict.message)
    return { consumed: true }
  }

  private startOneShot(host: HostEditor): { consumed: boolean } {
    const from = host.snapshot()
    this.oneShot.begin(from)
    this.inner.handleKey(ESCAPE, host)
    // Esc steps back one unit, but Vim's caret stays put unless it was past the last character.
    const atLineEnd = (from.text[from.cursor] ?? "\n") === "\n"
    if (!atLineEnd) {
      host.setCursor(from.cursor)
      this.inner.focus(host)
    }
    return { consumed: true }
  }

  /** Esc and Enter end the one-shot without running a command. Enter would submit the prompt. */
  private endsOneShot(key: Key): boolean {
    return !this.pending() && (key.key === "Escape" || key.key === "Enter") && !isChord(key)
  }

  /** After a key of the one-shot command: once the engine is idle again in normal mode, back to insert. */
  private afterOneShotKey(key: Key, host: HostEditor, result: { consumed: boolean }) {
    this.oneShot.note(key.key)
    if (this.inner.mode() !== "normal") this.oneShot.cancel()
    else if (!this.pending()) this.finishOneShot(host)
    return result
  }

  private finishOneShot(host: HostEditor): { consumed: boolean } {
    this.inner.handleKey(plain(this.oneShot.end(host.snapshot())), host)
    return { consumed: true }
  }
}
