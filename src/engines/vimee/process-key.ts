// Adapted from opencode-vim (MIT, Tarquinen), src/vim/vimee.ts (processKey and helpers). See THIRD_PARTY_NOTICES.md.
import {
  processKeystroke,
  resetContext,
  resolveMotion,
  type CursorPosition,
  type MotionRange,
  type VimAction,
  type VimContext,
} from "@vimee/core"
import { startBlockChange, swapCorners } from "./block"
import type { MotionBuffer } from "./buffer"
import { executeTextObject } from "./text-object-exec"
import { resolvePromptTextObject, textObjectOperator } from "./text-objects"
import { forwardWordRange } from "./word-motion"

export type YankAction = Extract<VimAction, { type: "yank" }> & { register?: string }

export interface Step {
  ctx: VimContext
  actions: VimAction[]
}

function runVimee(ctx: VimContext, buffer: MotionBuffer, key: string, ctrl: boolean): Step {
  const result = processKeystroke(key, ctx, buffer, ctrl, false)
  return { ctx: result.newCtx, actions: result.actions }
}

const isDigit = (token: string) => /^[0-9]$/.test(token)

/** One key through vimee, with the fixes vimee 0.3 needs. Yank actions carry the named register they wrote. */
export function processKey(ctx: VimContext, buffer: MotionBuffer, key: string, ctrl = false): Step {
  const register = ctx.selectedRegister
  const step = dispatch(ctx, buffer, key, ctrl)
  if (register) {
    for (const action of step.actions) if (action.type === "yank") (action as YankAction).register = register
  }
  return step
}

/** The block-mode keys vimee 0.3 lacks or gets wrong. */
function blockKey(ctx: VimContext, buffer: MotionBuffer, key: string): Step | undefined {
  if (ctx.mode !== "visual-block" || ctx.phase !== "idle" || !ctx.visualAnchor) return undefined
  if (key === "O") return swapCorners(ctx)
  if (key === "c") return startBlockChange(ctx, runVimee(ctx, buffer, "d", false))
  return undefined
}

function dispatch(ctx: VimContext, buffer: MotionBuffer, key: string, ctrl: boolean): Step {
  if (ctrl || ctx.mode === "insert") return runVimee(ctx, buffer, key, ctrl)
  const block = blockKey(ctx, buffer, key)
  if (block) return block
  if (key === "." && ctx.mode === "normal" && ctx.phase === "idle" && ctx.lastChange.length) {
    return repeatLastChange(ctx, buffer)
  }
  if (ctx.phase === "text-object-pending" && !ctx.operator) {
    const selected = selectTextObject(ctx, buffer, key)
    if (selected) return selected
  }
  const word = wordRange(ctx, buffer, key)
  if (word && ctx.phase === "idle") return moveTo(ctx, idleWordCursor(word, buffer))
  const range = ctx.operator ? operatorRange(ctx, buffer, key, word) : undefined
  if (range && ctx.operator) return runOperator(ctx, buffer, key, range)
  return plainKey(ctx, buffer, key)
}

/** `viq`, `vip` and friends: select the object instead of operating on it. */
function selectTextObject(ctx: VimContext, buffer: MotionBuffer, key: string): Step | undefined {
  const range = ctx.textObjectModifier ? resolvePromptTextObject(ctx.textObjectModifier, key, ctx.cursor, buffer) : null
  if (!range) return undefined
  const mode = range.linewise ? "visual-line" : ctx.mode
  const next = { ...resetContext(ctx), mode, visualAnchor: range.start, cursor: range.end }
  return { ctx: next, actions: [{ type: "cursor-move", position: range.end }] }
}

function moveTo(ctx: VimContext, cursor: CursorPosition): Step {
  return { ctx: { ...resetContext(ctx), cursor }, actions: [{ type: "cursor-move", position: cursor }] }
}

function idleWordCursor(range: MotionRange, buffer: MotionBuffer): CursorPosition {
  const { end } = range
  return { ...end, col: Math.min(end.col, Math.max(0, buffer.getLineLength(end.line) - 1)) }
}

function wordRange(ctx: VimContext, buffer: MotionBuffer, key: string): MotionRange | undefined {
  if (key !== "w" && key !== "W") return undefined
  if (ctx.phase !== "idle" && ctx.phase !== "operator-pending") return undefined
  return forwardWordRange(key, ctx.cursor, buffer, ctx.count || 1)
}

/** The range an operator applies to, when vimee's own handling is wrong or missing (text objects, `w`, `l`, `cc`). */
function operatorRange(ctx: VimContext, buffer: MotionBuffer, key: string, word?: MotionRange) {
  const operator = ctx.operator!
  if (!textObjectOperator(operator)) return undefined
  if (ctx.phase === "text-object-pending" && ctx.textObjectModifier) {
    return resolvePromptTextObject(ctx.textObjectModifier, key, ctx.cursor, buffer) ?? undefined
  }
  if (ctx.phase !== "operator-pending") return undefined
  const count = ctx.count || 1
  if (key === "l" || key === "ArrowRight") return exclusiveRight(ctx, buffer, count)
  if (key === operator) return wholeLines(ctx, buffer, count)
  if (operator === "c" && key === "w" && /\S/.test(buffer.getLine(ctx.cursor.line)[ctx.cursor.col] ?? "")) {
    return changeWord(ctx, buffer, count)
  }
  if (word) return deleteWordRange(operator, word, buffer)
  if (operator === "c") {
    const motion = resolveMotion(key, ctx.cursor, buffer, count, ctx.count > 0, ctx)
    if (motion?.range.linewise) return motion.range
  }
  return undefined
}

// Vimee 0.3 treats l as inclusive; Vim's operator motion is exclusive.
function exclusiveRight(ctx: VimContext, buffer: MotionBuffer, count: number): MotionRange {
  const { line, col } = ctx.cursor
  const end = { line, col: Math.min(buffer.getLineLength(line), col + count) }
  return { start: ctx.cursor, end, inclusive: false, linewise: false }
}

function wholeLines(ctx: VimContext, buffer: MotionBuffer, count: number): MotionRange {
  const last = Math.min(buffer.getLineCount() - 1, ctx.cursor.line + count - 1)
  return { start: { line: ctx.cursor.line, col: 0 }, end: { line: last, col: 0 }, inclusive: true, linewise: true }
}

// `cw` on a word acts like `ce`.
function changeWord(ctx: VimContext, buffer: MotionBuffer, count: number): MotionRange | undefined {
  const from = { ...ctx.cursor, col: ctx.cursor.col - 1 }
  const range = resolveMotion("e", from, buffer, count, ctx.count > 0, ctx)?.range
  if (range) range.start = ctx.cursor
  return range
}

// `dw` on the last word of a line stops before the newline.
function deleteWordRange(operator: string, range: MotionRange, buffer: MotionBuffer): MotionRange {
  const crossesLine = range.end.line > range.start.line
  const onWord = /\S/.test(buffer.getLine(range.start.line)[range.start.col] ?? "")
  const firstNonBlank = Math.max(0, buffer.getLine(range.end.line).search(/\S/))
  if (operator === "d" && crossesLine && onWord && range.end.col === firstNonBlank) {
    return { ...range, end: { line: range.end.line - 1, col: buffer.getLineLength(range.end.line - 1) } }
  }
  return range
}

/** Runs an operator over a range and records the keys that dot-repeat replays. */
function runOperator(ctx: VimContext, buffer: MotionBuffer, key: string, range: MotionRange): Step {
  const keys: string[] = []
  if (ctx.count) keys.push(...String(ctx.count))
  for (const token of ctx.pendingChange) if (!isDigit(token)) keys.push(token)
  keys.push(key)
  const result = executeTextObject(ctx.operator!, range, buffer, ctx)
  if (ctx.operator === "y") result.context.pendingChange = []
  else if (result.context.mode === "insert") result.context.pendingChange = keys
  else {
    result.context.lastChange = keys
    result.context.pendingChange = []
  }
  return { ctx: result.context, actions: result.actions }
}

function plainKey(ctx: VimContext, buffer: MotionBuffer, key: string): Step {
  const register = ctx.selectedRegister ? (ctx.registers[ctx.selectedRegister] ?? "") : ctx.register
  const emptyLinePut =
    ctx.mode === "normal" &&
    ctx.phase === "idle" &&
    (key === "p" || key === "P") &&
    buffer.getContent() === "" &&
    register.endsWith("\n")
  const step = runVimee(ctx, buffer, key, false)
  if (emptyLinePut) dropPlaceholderLine(step, buffer, key)
  return step
}

// Linewise puts into an empty prompt should fill it, not keep its placeholder line.
function dropPlaceholderLine(step: Step, buffer: MotionBuffer, key: string) {
  buffer.deleteLines(key === "p" ? 0 : buffer.getLineCount() - 1, 1)
  step.ctx.cursor = { line: 0, col: 0 }
  for (const action of step.actions) {
    if (action.type === "content-change") action.content = buffer.getContent()
    if (action.type === "cursor-move") action.position = step.ctx.cursor
  }
}

function repeatLastChange(ctx: VimContext, buffer: MotionBuffer): Step {
  const keys = [...ctx.lastChange]
  if (ctx.count) {
    while (isDigit(keys[0] ?? "")) keys.shift()
    keys.unshift(...String(ctx.count))
  }
  let current: VimContext = { ...ctx, count: 0 }
  const actions: VimAction[] = []
  for (const token of keys) {
    const step = processKey(current, buffer, token)
    current = step.ctx
    actions.push(...step.actions)
  }
  return { ctx: { ...current, lastChange: keys, pendingChange: [] }, actions }
}
