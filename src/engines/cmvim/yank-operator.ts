import type { Vim } from "@replit/codemirror-vim-core"
import type { Span } from "../../core/ports"
import { Pos } from "./pos"
import type { CmSession } from "./session"
import type { CmShim, Range } from "./shim"

type Cursor = { line: number; ch: number }

const isBefore = (a: Cursor, b: Cursor) => a.line < b.line || (a.line === b.line && a.ch < b.ch)
const earliest = (a: Cursor, b: Cursor) => (isBefore(b, a) ? b : a)

/** What Neovim reports for a yank: only more than two lines, like its default 'report'. */
function yankMessage(text: string, linewise: boolean, register: string | undefined): string | undefined {
  const lines = text.split("\n").length - (text.endsWith("\n") ? 1 : 0)
  if (!linewise || lines <= 2) return undefined
  return `${lines} lines yanked${register ? ` into "${register}` : ""}`
}

/** The brief note a yank leaves, in the wording of Neovim's report ("3 lines yanked") but shown for every yank. */
export function yankNote(text: string, linewise: boolean): string {
  const lines = text.split("\n").length - (text.endsWith("\n") ? 1 : 0)
  if (linewise || lines > 1) return `${lines} ${lines === 1 ? "line" : "lines"} yanked`
  return `${text.length} ${text.length === 1 ? "char" : "chars"} yanked`
}

/** The yank operator of the core never moves the caret back to the start of what it yanked, which Neovim does. */
export class YankOperator {
  private textObject = false

  constructor(private readonly onYank: (spans: Span[], note: string) => void) {}

  /** Before a key: `ip`, `a(` and the like leave the caret in the first column of their start, motions in the column they reach. */
  before(session: CmSession) {
    const input = session.vim.inputState
    this.textObject = !!input.operator && /^[ia]$/.test(input.keyBuffer[0] ?? "")
  }

  install(Vim: Vim) {
    Vim.defineOperator("yank", (cm, args, ranges, oldAnchor, newHead) => {
      const shim = cm as unknown as CmShim
      const vim = shim.state.vim!
      const text = shim.getSelection()
      Vim.getRegisterController().pushText(args.registerName, "yank", text, args.linewise, vim.visualBlock)
      this.onYank(this.spans(shim, ranges), yankNote(text, !!args.linewise))
      const message = yankMessage(text, !!args.linewise, args.registerName ?? undefined)
      if (message) shim.hooks.notify(message)
      return this.caret(shim, !!args.linewise, ranges, oldAnchor, newHead)
    })
  }

  private spans(cm: CmShim, ranges: Range[]): Span[] {
    const spans = ranges.map((r) => [r.anchor, r.head].map((p) => cm.indexFromPos(p as Pos)).sort((a, b) => a - b) as [number, number])
    return spans.filter(([from, to]) => to > from)
  }

  /** Where the caret goes: the start of the yanked text. */
  private caret(cm: CmShim, linewise: boolean, ranges: Range[], oldAnchor: Cursor, newHead?: Cursor): Pos {
    const vim = cm.state.vim!
    const { anchor, head } = vim.sel
    if (vim.visualMode) return this.visualCaret(vim.visualBlock, vim.visualLine, anchor, head)
    const top = earliest(ranges[0]!.anchor, ranges[0]!.head)
    if (!linewise) return new Pos(top.line, top.ch)
    if (this.textObject) return new Pos(top.line, 0)
    // `yy` reaches Infinity, a column of no use.
    if (newHead?.line === top.line && Number.isFinite(newHead.ch)) return new Pos(newHead.line, newHead.ch)
    return oldAnchor.line === top.line ? new Pos(oldAnchor.line, oldAnchor.ch) : new Pos(top.line, 0)
  }

  private visualCaret(block: boolean, line: boolean, anchor: Cursor, head: Cursor): Pos {
    if (block) return new Pos(Math.min(anchor.line, head.line), Math.min(anchor.ch, head.ch))
    if (!line) return Object.assign(new Pos(0, 0), earliest(anchor, head))
    return head.line < anchor.line ? new Pos(head.line, head.ch) : new Pos(anchor.line, 0)
  }
}
