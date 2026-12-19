import type { KeyResult } from "../../core/key-result"
import type { Key } from "../../core/ports"

/** The shape of the host's ComposerKeyResult. */
export interface RuneKeyResult {
  consume: true
  ops: KeyResult["ops"]
  selection?: { anchor: number; focus: number }
  reveal?: boolean
}

/**
 * Contract 1.23 has no `action`. The one action that is the key itself is Enter, which submits when it passes, so
 * a result that only asks for a submit on Enter lets the key through. Other actions (history by `j`/`k`, `:w`)
 * have no way in yet, so the key is consumed and does nothing.
 */
export function toRuneResult(result: KeyResult, key: Key): RuneKeyResult | false {
  if (!result.consume) return false
  if (result.action === "submit" && key.key === "Enter" && result.ops.length === 0) return false
  const out: RuneKeyResult = { consume: true, ops: result.ops }
  if (result.selection) out.selection = result.selection
  if (result.reveal) out.reveal = true
  return out
}
