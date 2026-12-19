import type { HostView, ViewPill } from "../../core/key-result"

/** The synchronous reads of the host's Composer service that a key needs. They reflect the state before the key. */
export interface ComposerReads {
  Text(): string
  Selection(): { start: number; stop: number }
  Pills(): readonly ViewPill[]
  UndoDepth(): number
}

/**
 * Offsets are UTF-16 code units, as the contract defines them. The host does not tell which end of a selection
 * is the caret, so `focus` is the end (the usual direction of a drag and of a keyboard selection).
 * `popoverOpen` is not in contract 1.23 and the host never calls the handler while composing.
 */
export function readView(composer: ComposerReads): HostView {
  const { start, stop } = composer.Selection()
  return {
    text: composer.Text(),
    selection: { anchor: start, focus: stop },
    pills: composer.Pills().map((pill) => ({ start: pill.start, stop: pill.stop, id: pill.id })),
    undoDepth: composer.UndoDepth(),
    popoverOpen: false,
    composing: false,
  }
}
