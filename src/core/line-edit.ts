/** Text edits of Vim's insert-mode chords, on snapshot text where every grapheme and pill is one unit. */

/** The edit's range `[from, to)` and the text that replaces it. */
export interface Edit {
  from: number
  to: number
  text: string
}

const SHIFT_WIDTH = 2
const isBlank = (char: string | undefined) => char === " " || char === "\t"
const isWord = (char: string) => /[\p{L}\p{N}_]/u.test(char)

export const lineStartOf = (text: string, offset: number) => text.lastIndexOf("\n", offset - 1) + 1

/** Ctrl-W: the whitespace and the word, or punctuation run, before the cursor. At a line start, the line break. */
export function deleteWordBack(text: string, cursor: number): Edit | undefined {
  if (cursor === 0) return undefined
  if (text[cursor - 1] === "\n") return { from: cursor - 1, to: cursor, text: "" }
  let from = cursor
  while (from > 0 && isBlank(text[from - 1])) from--
  const char = text[from - 1]
  if (char !== undefined && char !== "\n") {
    const word = isWord(char)
    while (from > 0 && !isBlank(text[from - 1]) && text[from - 1] !== "\n" && isWord(text[from - 1]!) === word) from--
  }
  return { from, to: cursor, text: "" }
}

/** Ctrl-U: everything before the cursor on its line. At a line start, the line break. */
export function deleteToLineStart(text: string, cursor: number): Edit | undefined {
  if (cursor === 0) return undefined
  const start = lineStartOf(text, cursor)
  return { from: start === cursor ? cursor - 1 : start, to: cursor, text: "" }
}

/** Ctrl-H: the unit before the cursor. */
export function deleteBack(cursor: number): Edit | undefined {
  return cursor === 0 ? undefined : { from: cursor - 1, to: cursor, text: "" }
}

/** Ctrl-T: indents the cursor's line by one shift width. */
export function indentLine(text: string, cursor: number): Edit & { cursor: number } {
  const start = lineStartOf(text, cursor)
  return { from: start, to: start, text: " ".repeat(SHIFT_WIDTH), cursor: cursor + SHIFT_WIDTH }
}

/** Ctrl-D: removes up to one shift width of the cursor's line indent. */
export function dedentLine(text: string, cursor: number): (Edit & { cursor: number }) | undefined {
  const start = lineStartOf(text, cursor)
  let width = 0
  while (width < SHIFT_WIDTH && isBlank(text[start + width])) width++
  if (width === 0) return undefined
  return { from: start, to: start + width, text: "", cursor: Math.max(start, cursor - width) }
}
