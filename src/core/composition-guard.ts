import type { HostEditor } from "./ports"

/** How many native undo steps one composition may take to revert. */
const MAX_UNDO = 5

/**
 * IME and dead-key composition cannot be cancelled, because its `beforeinput` events are not cancelable. Outside
 * insert mode the text it leaves behind is undone natively once the composition ends, so it never reaches the prompt.
 * The text is briefly visible, and the undone composition stays in the redo stack until the next edit.
 */
export class CompositionGuard {
  private before: string | undefined

  /** A composition started in a mode that does not type text. */
  start(host: HostEditor) {
    this.before = host.snapshot().text
  }

  /** Reverts what the composition typed. Returns whether the text is back to what it was. */
  end(host: HostEditor): boolean {
    const before = this.before
    this.before = undefined
    if (before === undefined) return false
    for (let i = 0; i < MAX_UNDO && host.snapshot().text !== before; i++) if (!host.undo()) break
    return host.snapshot().text === before
  }
}
