// Adapted from opencode-vim (MIT, Tarquinen), src/vim/vimee.ts (forwardWordRange). See THIRD_PARTY_NOTICES.md.
import type { CursorPosition, MotionRange, TextBuffer } from "@vimee/core"

/** Vim's `w`/`W` range. Vimee 0.3 stops at line ends, so this walks across lines itself. */
export function forwardWordRange(key: string, start: CursorPosition, buffer: TextBuffer, count: number): MotionRange {
  const big = key === "W"
  let { line, col } = start
  for (let index = 0; index < count; index++) {
    const text = buffer.getLine(line)
    const kind = wordClass(text[col], big)
    while (col < text.length && wordClass(text[col], big) === kind) col++
    while (col < text.length && /\s/.test(text[col]!)) col++
    while (col >= buffer.getLineLength(line) && line < buffer.getLineCount() - 1) {
      line++
      col = 0
      const next = buffer.getLine(line)
      if (!next.length) break
      while (col < next.length && /\s/.test(next[col]!)) col++
      if (col < next.length) break
    }
  }
  return { start, end: { line, col }, linewise: false, inclusive: false }
}

function wordClass(char: string | undefined, big: boolean) {
  if (!char || /\s/.test(char)) return "space"
  return big || /\w/.test(char) ? "word" : "punctuation"
}
