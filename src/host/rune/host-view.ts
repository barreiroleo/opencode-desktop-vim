import type { HostView, ViewPill } from "../../core/key-result"

/** The synchronous reads of the host's Composer service that a key needs. They reflect the state before the key. */
export interface ComposerReads {
  Text(): string
  Selection(): { start: number; stop: number }
  Pills(): readonly ViewPill[]
  UndoDepth(): number
}

/** The fields of the key event that describe the composer. */
export interface ViewFields {
  popoverOpen?: boolean
  anchor?: number
  focus?: number
}

/**
 * Offsets are UTF-16 code units, as the contract defines them. The event gives the selection with its direction:
 * `focus` is the caret end and sits before `anchor` for a backward selection. Without them `Composer.Selection()`
 * only has the ordered range, so `focus` is its end. The host never calls the handler while composing.
 */
export function readView(composer: ComposerReads, fields: ViewFields = {}): HostView {
  const { anchor, focus } = readSelection(composer, fields)
  return {
    text: composer.Text(),
    selection: { anchor, focus },
    pills: composer.Pills().map((pill) => ({ start: pill.start, stop: pill.stop, id: pill.id })),
    undoDepth: composer.UndoDepth(),
    popoverOpen: fields.popoverOpen === true,
    composing: false,
  }
}

function readSelection(composer: ComposerReads, { anchor, focus }: ViewFields) {
  if (typeof anchor === "number" && typeof focus === "number") return { anchor, focus }
  const { start, stop } = composer.Selection()
  return { anchor: start, focus: stop }
}
