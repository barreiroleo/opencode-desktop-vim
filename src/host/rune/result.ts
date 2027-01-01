import type { ComposerAction, ComposerDecorations, KeyResult } from "../../core/key-result"
import type { Key } from "../../core/ports"

/** The edit plan also serves as the return value on hosts without buffered writes. */
export interface RuneKeyResult {
  consume: true
  ops: KeyResult["ops"]
  selection?: { anchor: number; focus: number }
  reveal?: boolean
  action?: ComposerAction
  decor?: ComposerDecorations
}

/**
 * Enter that only asks to submit lets the key through, because the app's own Enter is exactly that action, and it
 * also respects what the app does with Enter while a popover or a picker is open. Every other action (`ZZ`, `:w`,
 * history by `j`/`k`, popover navigation) goes out as `action`, which the host runs after the edits and the selection.
 */
export function toRuneResult(result: KeyResult, key: Key): RuneKeyResult | false {
  if (!result.consume) return false
  if (result.action === "submit" && key.key === "Enter" && result.ops.length === 0) return false
  const out: RuneKeyResult = { consume: true, ops: result.ops }
  if (result.selection) out.selection = result.selection
  if (result.reveal) out.reveal = true
  if (result.action) out.action = result.action
  if (result.decor) out.decor = result.decor
  return out
}
