/** Offsets in UTF-16 code units of the composer's real text, as contract 1.23 of the host defines them. */
export type ComposerOp =
  | { kind: "replace"; start: number; stop: number; text: string }
  | { kind: "undo" }
  | { kind: "redo" }

export type ComposerAction = "submit" | "historyPrev" | "historyNext" | "newline" | "suggestNext" | "suggestPrev" | "suggestAccept"

/**
 * What the plugin answers to one key. The host applies it inside the key event: `ops` in order (consecutive
 * replaces are one undo step), then `selection`, `reveal` and `action`.
 * Invariant: a result with ops, a selection or an action has `consume: true`. A pass changes nothing.
 */
export interface KeyResult {
  consume: boolean
  ops: ComposerOp[]
  selection?: { anchor: number; focus: number }
  reveal?: boolean
  action?: ComposerAction
}

/** The key continues its normal path in the host. */
export const PASS: KeyResult = Object.freeze({ consume: false, ops: [] }) as KeyResult

/** A mention pill in the composer: `[start, stop)` of the real text. */
export interface ViewPill {
  start: number
  stop: number
  id: string
}

/** What the host shows before the key is applied. This is everything the plugin reads from it. */
export interface HostView {
  text: string
  selection: { anchor: number; focus: number }
  pills: readonly ViewPill[]
  /** Length of the native undo history. */
  undoDepth: number
  popoverOpen: boolean
  composing: boolean
}
