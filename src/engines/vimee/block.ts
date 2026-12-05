import type { CursorPosition, VimContext } from "@vimee/core"
import type { Span } from "../../core/ports"
import { lineSpan } from "./buffer"
import type { Step } from "./process-key"

export interface BlockBounds {
  top: number
  bottom: number
  left: number
  /** Inclusive. */
  right: number
}

export function blockBounds(cursor: CursorPosition, anchor: CursorPosition): BlockBounds {
  return {
    top: Math.min(cursor.line, anchor.line),
    bottom: Math.max(cursor.line, anchor.line),
    left: Math.min(cursor.col, anchor.col),
    right: Math.max(cursor.col, anchor.col),
  }
}

/** The selected units of a block selection, one span per line. Lines shorter than the block contribute what they have. */
export function blockSpans(text: string, cursor: CursorPosition, anchor: CursorPosition): Span[] {
  const { top, bottom, left, right } = blockBounds(cursor, anchor)
  const spans: Span[] = []
  for (let line = top; line <= bottom; line++) {
    const [start, end] = lineSpan(text, line, line)
    const span: Span = [Math.min(start + left, end), Math.min(start + right + 1, end)]
    if (span[0] < span[1]) spans.push(span)
  }
  return spans
}

/** `O`: moves to the other corner of the same line. Vimee 0.3 does nothing. */
export function swapCorners(ctx: VimContext): Step {
  const cursor = { line: ctx.cursor.line, col: ctx.visualAnchor!.col }
  const visualAnchor = { line: ctx.visualAnchor!.line, col: ctx.cursor.col }
  return { ctx: { ...ctx, cursor, visualAnchor }, actions: [{ type: "cursor-move", position: cursor }] }
}

/**
 * `c`: the delete vimee made, then an insert at the block's left edge that Esc repeats on every line.
 * Vimee 0.3 only changes the first line.
 */
export function startBlockChange(before: VimContext, deleted: Step): Step {
  const { top, bottom, left } = blockBounds(before.cursor, before.visualAnchor!)
  const cursor = { line: top, col: left }
  const blockInsert = { startLine: top, endLine: bottom, col: left, cursorAtInsertStart: cursor }
  const ctx: VimContext = { ...deleted.ctx, mode: "insert", visualAnchor: null, cursor, blockInsert }
  return { ctx, actions: [...deleted.actions, { type: "cursor-move", position: cursor }] }
}
