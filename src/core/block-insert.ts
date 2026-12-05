import type { HostEditor } from "./ports"
import { minimalEdit } from "./diff"

export interface BlockInsert {
  startLine: number
  endLine: number
  col: number
}

/** What was typed at `col` of `line`, when `after` is `before` plus a single run of text inserted there. */
function typedAt(before: string, after: string, col: number): string | undefined {
  const added = after.length - before.length
  if (added <= 0 || !after.startsWith(before.slice(0, col)) || !after.endsWith(before.slice(col))) return undefined
  return after.slice(col, col + added)
}

/**
 * The text with `typed` repeated on the lines below the first one. `I` and `c` skip lines that end before the
 * column, and `A` pads them with spaces.
 */
export function repeatOnLines(text: string, block: BlockInsert, typed: string, append: boolean): string {
  const lines = text.split("\n")
  for (let line = block.startLine + 1; line <= Math.min(block.endLine, lines.length - 1); line++) {
    const current = lines[line]!
    if (current.length < block.col && !append) continue
    const padded = current.padEnd(block.col)
    lines[line] = padded.slice(0, block.col) + typed + padded.slice(block.col)
  }
  return lines.join("\n")
}

/**
 * Esc after a block `I`, `A` or `c`: repeats the text typed on the first line onto the other lines of the block.
 * Does nothing when the typing is not one run of text on that line, e.g. it holds a line break.
 * Returns whether the typing was repeated.
 */
export function repeatBlockInsert(host: HostEditor, block: BlockInsert, entryText: string, append: boolean): boolean {
  const { text, cursor } = host.snapshot()
  const before = entryText.split("\n")
  const after = text.split("\n")
  if (before.length !== after.length) return false
  const typed = typedAt(before[block.startLine] ?? "", after[block.startLine] ?? "", block.col)
  if (typed === undefined) return false
  const edit = minimalEdit(text, repeatOnLines(text, block, typed, append))
  if (!edit) return true
  host.replace(edit.from, edit.to, edit.text)
  host.setCursor(cursor)
  return true
}
