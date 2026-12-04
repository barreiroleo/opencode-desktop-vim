// Adapted from opencode-vim (MIT, Tarquinen), src/vim/text-objects.ts. See THIRD_PARTY_NOTICES.md.
import type { TextBuffer, CursorPosition, MotionRange, Operator, VimContext } from "@vimee/core"

export function textObjectAlias(key: string, ctx: VimContext) {
  if (ctx.phase !== "text-object-pending") return undefined
  if (key === "b") return "("
  if (key === "B") return "{"
  return undefined
}

export function textObjectOperator(operator: Operator): operator is "y" | "d" | "c" {
  return operator === "y" || operator === "d" || operator === "c"
}

export function resolvePromptTextObject(
  modifier: "i" | "a",
  key: string,
  cursor: CursorPosition,
  buffer: TextBuffer,
): MotionRange | null {
  if (key === "q") return quoteRange(modifier, cursor, buffer)
  if (key !== "p") return null
  return paragraphRange(modifier, cursor, buffer)
}

function quoteRange(modifier: "i" | "a", cursor: CursorPosition, buffer: TextBuffer): MotionRange | null {
  const pair = quoteObjectPair(cursor, buffer)
  if (!pair) return null
  const start = modifier === "i" ? pair.open + 1 : pair.open
  const end = modifier === "i" ? pair.close - 1 : pair.close
  return {
    start: { line: cursor.line, col: start },
    end: { line: cursor.line, col: Math.max(start, end) },
    linewise: false,
    inclusive: end >= start,
  }
}

function paragraphRange(modifier: "i" | "a", cursor: CursorPosition, buffer: TextBuffer): MotionRange | null {
  const count = buffer.getLineCount()
  if (count === 0) return null

  const line = Math.max(0, Math.min(count - 1, cursor.line))
  let start = line
  while (start < count && blankLine(buffer.getLine(start))) start++
  if (start >= count) {
    start = line
    while (start >= 0 && blankLine(buffer.getLine(start))) start--
  }
  if (start < 0 || start >= count) return null

  let end = start
  while (start > 0 && !blankLine(buffer.getLine(start - 1))) start--
  while (end < count - 1 && !blankLine(buffer.getLine(end + 1))) end++

  if (modifier === "a") {
    if (end < count - 1 && blankLine(buffer.getLine(end + 1))) {
      end++
      while (end < count - 1 && blankLine(buffer.getLine(end + 1))) end++
    } else {
      while (start > 0 && blankLine(buffer.getLine(start - 1))) start--
    }
  }

  return {
    start: { line: start, col: 0 },
    end: { line: end, col: Math.max(0, buffer.getLineLength(end) - 1) },
    linewise: true,
    inclusive: true,
  }
}

function quoteObjectPair(cursor: CursorPosition, buffer: TextBuffer) {
  let best: { open: number; close: number; distance: number } | undefined
  for (const quote of ['"', "'", "`"] as const) {
    const pair = quotePair(cursor, buffer, quote)
    if (!pair) continue
    if (!best || pair.distance < best.distance) best = pair
  }
  return best
}

function quotePair(cursor: CursorPosition, buffer: TextBuffer, quote: string) {
  const line = buffer.getLine(cursor.line)
  let open = -1
  let close = -1
  let inQuote = false
  let quoteStart = -1

  for (let index = 0; index < line.length; index++) {
    if (line[index] !== quote || escaped(line, index)) continue
    if (!inQuote) {
      quoteStart = index
      inQuote = true
      continue
    }
    if (cursor.col >= quoteStart && cursor.col <= index) {
      return { open: quoteStart, close: index, distance: 0 }
    }
    inQuote = false
  }

  for (let index = cursor.col; index < line.length; index++) {
    if (line[index] !== quote || escaped(line, index)) continue
    if (open === -1) open = index
    else {
      close = index
      break
    }
  }
  if (open !== -1 && close !== -1) return { open, close, distance: open - cursor.col }

  close = -1
  open = -1
  for (let index = cursor.col; index >= 0; index--) {
    if (line[index] !== quote || escaped(line, index)) continue
    if (close === -1) close = index
    else {
      open = index
      break
    }
  }
  if (open !== -1 && close !== -1) return { open, close, distance: cursor.col - close }
  return undefined
}

function blankLine(line: string) {
  return line.trim().length === 0
}

function escaped(line: string, index: number) {
  let slashCount = 0
  for (let cursor = index - 1; cursor >= 0 && line[cursor] === "\\"; cursor--) slashCount++
  return slashCount % 2 === 1
}
