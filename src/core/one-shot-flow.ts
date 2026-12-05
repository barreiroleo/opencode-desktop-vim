import { ESCAPE, isChord, plain } from "./guard-keys"
import { OneShot } from "./one-shot"
import type { HostEditor, Key, VimEngine } from "./ports"

type Result = { consumed: boolean }

/** Ctrl-O drives the engine: leave insert mode, let one normal command run, then re-enter insert mode. */
export class OneShotFlow {
  private readonly state = new OneShot()

  constructor(
    private readonly inner: VimEngine,
    /** Whether the engine or the guard still waits for keys of the command. */
    private readonly pending: () => boolean,
  ) {}

  get active(): boolean {
    return this.state.active
  }

  cancel() {
    this.state.cancel()
  }

  start(host: HostEditor): Result {
    const from = host.snapshot()
    this.state.begin(from)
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
  ends(key: Key): boolean {
    return !this.pending() && (key.key === "Escape" || key.key === "Enter") && !isChord(key)
  }

  /** After a key of the one-shot command: once the engine is idle again in normal mode, back to insert. */
  afterKey(key: Key, host: HostEditor, result: Result): Result {
    this.state.note(key.key)
    if (this.inner.mode() !== "normal") this.state.cancel()
    else if (!this.pending()) this.finish(host)
    return result
  }

  finish(host: HostEditor): Result {
    this.inner.handleKey(plain(this.state.end(host.snapshot())), host)
    return { consumed: true }
  }
}
