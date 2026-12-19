import type { KeyResult } from "../../core/key-result"

/** What an edit applied after the key event needs from the host's Composer service. */
export interface DeferredComposer {
  Text(): string
  SetText(text: string): void
  SetSelection(anchor: number, focus: number): boolean
}

const replaceRange = (text: string, start: number, stop: number, inserted: string) => text.slice(0, start) + inserted + text.slice(stop)

/**
 * Applies the edits an engine makes after its key returned, such as `p` once the clipboard read finished. The
 * key event is over, so the result cannot go back to the host. Contract 1.23 has no call that applies replace ops
 * outside the key hook, so the final text is set whole.
 * Limitations: it is one undo step that the plugin's undo ledger does not know about, and mention pills become plain text.
 * TODO: use `Composer.ReplaceRanges(ops)` once the fork adds it.
 */
export function applyDeferred(composer: DeferredComposer, result: KeyResult): void {
  let text = composer.Text()
  for (const op of result.ops) {
    if (op.kind === "replace") text = replaceRange(text, op.start, op.stop, op.text)
  }
  if (text !== composer.Text()) composer.SetText(text)
  if (result.selection) composer.SetSelection(result.selection.anchor, result.selection.focus)
}
