import type { Snapshot } from "./ports"

/**
 * Ctrl-O: one normal-mode command from insert mode. The engine leaves insert mode like Esc does, which moves the
 * caret one unit back. Once the command is done, `a` or `i` puts the caret where Vim would have kept it.
 */
export class OneShot {
  private from: Snapshot | undefined
  private last = ""

  get active(): boolean {
    return this.from !== undefined
  }

  begin(at: Snapshot) {
    this.from = at
    this.last = ""
  }

  /** Remembers the key that ran, because `$` leaves the caret past the last character. */
  note(key: string) {
    this.last = key
  }

  /** Ends the one-shot and returns the key that re-enters insert mode, or undefined if it is not wanted. */
  end(now: Snapshot): "a" | "i" {
    const from = this.from
    this.from = undefined
    if (!from) return "i"
    const keptBack = now.text === from.text && now.cursor === from.cursor - 1 && from.text[from.cursor - 1] !== "\n"
    const atEnd = this.last === "$" && (now.text[now.cursor + 1] ?? "\n") === "\n"
    return keptBack || atEnd ? "a" : "i"
  }

  cancel() {
    this.from = undefined
  }
}
