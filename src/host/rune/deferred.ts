import type { ComposerOp, KeyResult } from "../../core/key-result"

/** What an edit applied after the key event needs from the host's Composer service. */
export interface DeferredComposer {
  ReplaceRanges(ops: ComposerOp[], selection?: { anchor: number; focus: number }): boolean
}

/**
 * The single way an edit reaches the composer after its key returned, such as `p` once the clipboard read
 * finished. The key event is over, so the result cannot go back to the host; `Composer.ReplaceRanges` applies it
 * the same way: consecutive replaces are one undo step, a range that cuts a pill covers it, and the selection comes last.
 * Like the host's other edits it lands on the next poll, and returns false when no composer is active (the edit is lost).
 * The result's `action` cannot be run from here. Engines do not ask for one after their key returned.
 */
export function applyDeferred(composer: DeferredComposer, result: KeyResult): void {
  if (result.ops.length === 0 && !result.selection) return
  composer.ReplaceRanges(result.ops, result.selection)
}
