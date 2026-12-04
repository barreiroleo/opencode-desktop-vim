import { TextBuffer, type CursorPosition } from "@vimee/core"

/** Vimee edits and motions, while the host owns undo history. */
export class MotionBuffer extends TextBuffer {
  override saveUndoPoint() {}
}

export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

/** Line and column of an offset in encoded text, where one unit is one column. */
export function positionOf(text: string, offset: number): CursorPosition {
  const at = clamp(offset, 0, text.length)
  const lineStart = text.lastIndexOf("\n", at - 1) + 1
  let line = 0
  for (let i = text.indexOf("\n"); i !== -1 && i < at; i = text.indexOf("\n", i + 1)) line++
  return { line, col: at - lineStart }
}

export function offsetOf(text: string, position: CursorPosition): number {
  let start = 0
  for (let line = 0; line < position.line; line++) {
    const next = text.indexOf("\n", start)
    if (next === -1) return text.length
    start = next + 1
  }
  const end = text.indexOf("\n", start)
  const length = (end === -1 ? text.length : end) - start
  return start + clamp(position.col, 0, length)
}

/** Normal-mode cursors sit on a character, never past the end of a non-empty line. */
export function clampNormal(text: string, offset: number): number {
  const at = clamp(offset, 0, text.length)
  const atLineEnd = at === text.length || text[at] === "\n"
  const lineEmpty = at === 0 || text[at - 1] === "\n"
  return atLineEnd && !lineEmpty ? at - 1 : at
}

/** Offset span [from, to) of lines `first..last`, without the trailing newline. */
export function lineSpan(text: string, first: number, last: number): [number, number] {
  const from = offsetOf(text, { line: first, col: 0 })
  const to = offsetOf(text, { line: last, col: Number.MAX_SAFE_INTEGER })
  return [from, to]
}
