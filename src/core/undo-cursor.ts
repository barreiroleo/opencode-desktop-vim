import { minimalEdit, type Replacement } from "./diff"

/** How far the changed region of `before` to `after` can slide left over identical units, so it is equally the change. */
function slack(before: string, after: string, { from, to, text }: Replacement): number {
  let slide = 0
  while (slide < from) {
    const unit = after[from - 1 - slide]
    if (text.length > 0 && after[from + text.length - 1 - slide] !== unit) break
    if (to > from && before[to - 1 - slide] !== unit) break
    slide++
  }
  return slide
}

/** Normal-mode carets sit on a character, never past the end of a non-empty line. */
function onCharacter(text: string, offset: number): number {
  const at = Math.max(0, Math.min(text.length, offset))
  const atLineEnd = at === text.length || text[at] === "\n"
  const lineEmpty = at === 0 || text[at - 1] === "\n"
  return atLineEnd && !lineEmpty ? at - 1 : at
}

/**
 * Where Vim leaves the caret after an undo or redo: at the start of the changed text. The same change can often be
 * placed at several offsets (`x` on `aab`), so the one nearest the caret before the undo is taken.
 */
export function undoCursor(before: string, after: string, caret: number): number | undefined {
  const edit = minimalEdit(before, after)
  if (!edit) return undefined
  const earliest = edit.from - slack(before, after, edit)
  return onCharacter(after, Math.max(earliest, Math.min(edit.from, caret)))
}
