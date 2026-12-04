// Adapted from opencode-vim (MIT, Tarquinen), src/vim/text-objects.ts. See THIRD_PARTY_NOTICES.md.
import {
  executeOperatorOnRange,
  resetContext,
  type TextBuffer,
  type CursorPosition,
  type MotionRange,
  type Operator,
  type VimAction,
  type VimContext,
  type VimMode,
} from "@vimee/core"

export function executeTextObject(operator: Operator, range: MotionRange, buffer: TextBuffer, ctx: VimContext) {
  if (operator !== "y") buffer.saveUndoPoint(ctx.cursor)
  if (operator === ">" || operator === "<") {
    const result = executeOperatorOnRange(operator, range, buffer, ctx.cursor, {
      style: ctx.indentStyle,
      width: ctx.indentWidth,
    })
    const cursor = { line: result.newCursor.line, col: Math.max(0, buffer.getLine(result.newCursor.line).search(/\S/)) }
    return {
      actions: [...result.actions, { type: "cursor-move", position: cursor }] as VimAction[],
      context: { ...resetContext(ctx), cursor },
      yankedText: "",
    }
  }
  const result = range.linewise
    ? executeLinewiseTextObject(operator, range, buffer, ctx.cursor)
    : executeCharwiseTextObject(operator, range, buffer)
  const registers = ctx.selectedRegister
    ? { ...ctx.registers, [ctx.selectedRegister]: result.yankedText }
    : ctx.registers
  const context = {
    ...resetContext(ctx),
    mode: result.mode,
    cursor: result.cursor,
    register: result.yankedText,
    registers,
    statusMessage: result.statusMessage,
  }
  const actions: VimAction[] = [
    { type: "yank", text: result.yankedText },
    ...result.actions,
    { type: "mode-change", mode: result.mode },
    { type: "cursor-move", position: result.cursor },
  ]
  return { actions, context, yankedText: result.yankedText }
}

function executeLinewiseTextObject(operator: Operator, range: MotionRange, buffer: TextBuffer, cursor: CursorPosition) {
  const startLine = Math.min(range.start.line, range.end.line)
  const endLine = Math.max(range.start.line, range.end.line)
  const lineCount = endLine - startLine + 1
  const yankedText =
    buffer
      .getLines()
      .slice(startLine, endLine + 1)
      .join("\n") + "\n"
  if (operator === "y") {
    const col = Math.min(cursor.col, Math.max(0, buffer.getLineLength(startLine) - 1))
    return {
      actions: [] as VimAction[],
      cursor: { line: startLine, col },
      mode: "normal" as VimMode,
      yankedText,
      statusMessage: lineCount >= 2 ? `${lineCount} lines yanked` : "",
    }
  }

  buffer.deleteLines(startLine, lineCount)
  if (operator === "c") buffer.insertLine(startLine, "")
  else if (buffer.getLineCount() === 0) buffer.insertLine(0, "")
  const line = Math.min(startLine, buffer.getLineCount() - 1)
  return {
    actions: [{ type: "content-change", content: buffer.getContent() }] as VimAction[],
    cursor: { line, col: 0 },
    mode: (operator === "c" ? "insert" : "normal") as VimMode,
    yankedText,
    statusMessage: lineCount >= 2 ? `${lineCount} fewer lines` : "",
  }
}

function executeCharwiseTextObject(operator: Operator, range: MotionRange, buffer: TextBuffer) {
  const ordered = orderedRange(range)
  const endCol = range.inclusive ? ordered.end.col + 1 : ordered.end.col
  const yankedText = textInRange(buffer, ordered.start, { line: ordered.end.line, col: endCol })
  if (operator === "y") {
    return {
      actions: [] as VimAction[],
      cursor: ordered.start,
      mode: "normal" as VimMode,
      yankedText,
      statusMessage: yankedText.split("\n").length >= 2 ? `${yankedText.split("\n").length} lines yanked` : "",
    }
  }

  const linesBefore = buffer.getLineCount()
  buffer.deleteRange(ordered.start.line, ordered.start.col, ordered.end.line, endCol)
  const linesRemoved = linesBefore - buffer.getLineCount()
  return {
    actions: [{ type: "content-change", content: buffer.getContent() }] as VimAction[],
    cursor: {
      line: ordered.start.line,
      col:
        operator === "c"
          ? ordered.start.col
          : Math.min(ordered.start.col, Math.max(0, buffer.getLineLength(ordered.start.line) - 1)),
    },
    mode: (operator === "c" ? "insert" : "normal") as VimMode,
    yankedText,
    statusMessage: linesRemoved >= 2 ? `${linesRemoved} fewer lines` : "",
  }
}

export function orderedRange(range: MotionRange) {
  if (range.start.line > range.end.line || (range.start.line === range.end.line && range.start.col > range.end.col)) {
    return { start: range.end, end: range.start }
  }
  return { start: range.start, end: range.end }
}

function textInRange(buffer: TextBuffer, start: CursorPosition, end: CursorPosition) {
  if (start.line === end.line) return buffer.getLine(start.line).slice(start.col, end.col)
  const lines = [buffer.getLine(start.line).slice(start.col)]
  for (let line = start.line + 1; line < end.line; line++) lines.push(buffer.getLine(line))
  lines.push(buffer.getLine(end.line).slice(0, end.col))
  return lines.join("\n")
}
