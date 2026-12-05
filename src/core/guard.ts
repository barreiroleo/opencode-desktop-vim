import type { HostEditor, Key, Mode, VimEngine } from "./ports"
import { UnsupportedFilter, type Verdict } from "./unsupported"

export interface GuardDeps {
  inner: VimEngine
  /** Shows a short message to the user. */
  notify?: (message: string) => void
}

const ESCAPE: Key = { key: "Escape", ctrl: false, alt: false, meta: false, shift: false }

/** Ctrl-[ is Esc. */
const normalize = (key: Key): Key => (key.ctrl && key.key === "[" ? ESCAPE : key)

/** Shift alone does not make a chord. */
const isChord = (key: Key) => key.ctrl || key.alt || key.meta

const COMMAND_NAMES = new Set(["Enter", "Escape", "Backspace"])

/** A character or one of the few named keys that take part in a Vim command. Modifiers and F-keys do not. */
const isCommandKey = (key: Key) => COMMAND_NAMES.has(key.key) || [...key.key].length === 1

/**
 * Wraps any engine with the behaviour that does not depend on it: key sequences the engine does not implement are
 * consumed whole, so they never type text or submit the prompt.
 */
export class GuardedEngine implements VimEngine {
  private readonly filter = new UnsupportedFilter()
  private readonly inner: VimEngine
  private readonly notify: (message: string) => void

  constructor(deps: GuardDeps) {
    this.inner = deps.inner
    this.notify = deps.notify ?? (() => undefined)
  }

  mode(): Mode {
    return this.inner.mode()
  }

  pending(): boolean {
    return this.inner.pending() || this.filter.busy
  }

  /** The text of a command line being swallowed, for display. */
  commandLine(): string {
    return this.filter.commandLine
  }

  handleKey(raw: Key, host: HostEditor): { consumed: boolean } {
    const key = normalize(raw)
    if (isChord(key) || !isCommandKey(key)) return this.passing(key, host)
    const verdict = this.filter.feed(key, this.inner.mode())
    if (verdict.kind === "discard") return this.discard(verdict, host)
    return this.forward(key, host)
  }

  focus(host: HostEditor): void {
    this.filter.clear()
    this.inner.focus(host)
  }

  suspend(): void {
    this.filter.clear()
    this.inner.suspend()
  }

  reset(): void {
    this.filter.clear()
    this.inner.reset()
  }

  /** Chords, modifiers and named keys are no part of a command, but while a swallow goes on nothing reaches the engine. */
  private passing(key: Key, host: HostEditor): { consumed: boolean } {
    if (this.filter.busy) return { consumed: true }
    return this.forward(key, host)
  }

  private forward(key: Key, host: HostEditor): { consumed: boolean } {
    const result = this.inner.handleKey(key, host)
    if (!this.inner.pending()) this.filter.reset()
    return result
  }

  private discard(verdict: Extract<Verdict, { kind: "discard" }>, host: HostEditor): { consumed: boolean } {
    if (verdict.cancel && this.inner.pending()) this.inner.handleKey(ESCAPE, host)
    if (verdict.message) this.notify(verdict.message)
    return { consumed: true }
  }
}
