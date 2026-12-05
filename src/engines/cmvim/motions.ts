import type { Vim } from "@replit/codemirror-vim-core"
import { Pos } from "./pos"
import { quoteMotion } from "./quote-object"
import type { CmShim } from "./shim"

const isEmpty = (cm: CmShim, line: number) => !cm.getLine(line)

/** The empty line `repeat` paragraphs down, or one past the last line. */
function paragraphEnd(cm: CmShim, from: number, repeat: number): number {
  let line = from
  for (let left = repeat; line <= cm.lastLine() && left > 0; line++) {
    if (!isEmpty(cm, line) && isEmpty(cm, line + 1)) left--
  }
  return line
}

/** `g_`: the last non-blank character of the line `count - 1` lines down. The core has no such motion and runs `_`. */
function lastNonBlank(cm: CmShim, head: Pos, args: { repeat?: number }): Pos {
  const line = Math.min(head.line + (args.repeat ?? 1) - 1, cm.lastLine())
  const text = cm.getLine(line)
  return new Pos(line, Math.max(0, text.trimEnd().length - 1))
}

/**
 * `}`. After an operator, an exclusive motion that ends in the first column and starts at or before the first non-blank
 * of its line becomes linewise (Vim's o_v rule). The core only trims the end to the previous line, so `d}` left an empty line.
 */
function nextParagraph(cm: CmShim, head: Pos, args: { repeat?: number; linewise?: boolean }, input: { operator?: string | null }): Pos {
  const end = paragraphEnd(cm, head.line, args.repeat ?? 1)
  const startsAtLineStart = head.ch <= Math.max(0, cm.getLine(head.line).search(/\S/))
  if (!input.operator || cm.state.vim!.visualMode || end > cm.lastLine() || end === head.line || !startsAtLineStart) return new Pos(end, 0)
  args.linewise = true
  return new Pos(end - 1, 0)
}

/** `a"`, `a'` and `a\`` after an operator, which take the white space like Neovim. In visual mode the core's own object is kept. */
function defineQuoteObjects(Vim: Vim, flags: MotionFlags) {
  for (const [name, quote] of [["Double", '"'], ["Single", "'"], ["Backtick", "`"]] as const) {
    const line = (cm: unknown, head: Pos) => (cm as CmShim).getLine(head.line)
    Vim.defineMotion(`aroundQuote${name}`, (cm, head) => quoteMotion(line(cm, head as Pos), head as Pos, quote, { spaces: !flags.plainQuote }))
    Vim.defineMotion(`selectAroundQuote${name}`, (cm, head) => quoteMotion(line(cm, head as Pos), head as Pos, quote, { visual: true, spaces: !flags.plainQuote }))
    Vim.mapCommand(`a${quote}`, "motion", `aroundQuote${name}`, {}, { context: "operatorPending" })
    Vim.mapCommand(`a${quote}`, "motion", `selectAroundQuote${name}`, {}, { context: "visual" })
  }
}

/** Set by the engine for the key it is about to run. */
export interface MotionFlags {
  /** `aq` is the plugin's nearest-quote object, which takes the quotes only. */
  plainQuote: boolean
}

/** Motions Neovim has and the core lacks or runs differently. */
export function defineMotions(Vim: Vim, flags: MotionFlags) {
  defineQuoteObjects(Vim, flags)
  Vim.defineMotion("moveToLastNonBlank", (cm, head, args) => lastNonBlank(cm as unknown as CmShim, head as Pos, args))
  Vim.mapCommand("g_", "motion", "moveToLastNonBlank", { inclusive: true }, {})
  Vim.defineMotion("moveToNextParagraph", (cm, head, args, _vim, input) => nextParagraph(cm as unknown as CmShim, head as Pos, args, input))
  Vim.mapCommand("}", "motion", "moveToNextParagraph", { toJumplist: true }, {})
}
