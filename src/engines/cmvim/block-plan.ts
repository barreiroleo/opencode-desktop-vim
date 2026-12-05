import { repeatBlockInsert, type BlockInsert } from "../../core/block-insert"
import type { HostEditor } from "../../core/ports"
import { Pos } from "./pos"
import type { CmSession } from "./session"

interface Plan extends BlockInsert {
  append: boolean
  /** The block's left column. After `I` and `A` Neovim leaves the caret at its top left, after `c` where Esc puts it. */
  left: number
  keepCaret: boolean
}

const ENTRIES: Record<string, boolean> = { I: false, c: false, A: true }

/**
 * Visual block `I`, `A` and `c`. The core puts a caret on every line of the block, but the shim clips them to short lines,
 * so it types into the wrong column. Here the insert runs on the first line only, and Esc repeats the typed text on the
 * other lines like Neovim: `I` and `c` skip short lines, `A` pads them.
 */
export class BlockPlan {
  private plan: Plan | undefined

  /** Before the key: remembers the block an insert command is about to start from. */
  before(session: CmSession, name: string) {
    this.plan = undefined
    const { vim } = session
    if (!vim.visualBlock || !(name in ENTRIES)) return
    const { anchor, head } = vim.sel
    if (!Number.isFinite(head.ch)) return
    const append = ENTRIES[name]!
    const left = Math.min(anchor.ch, head.ch)
    const col = append ? Math.max(anchor.ch, head.ch) + 1 : left
    this.plan = { startLine: Math.min(anchor.line, head.line), endLine: Math.max(anchor.line, head.line), col, left, append, keepCaret: name === "c" }
  }

  /** After the key: when insert mode began, leaves one caret on the first line, padded for `A`. */
  begin(session: CmSession) {
    const plan = this.plan
    if (!plan) return
    if (!session.vim.insertMode) return void (this.plan = undefined)
    const { cm } = session
    const length = cm.getLine(plan.startLine).length
    if (plan.append && length < plan.col) cm.replaceRange(" ".repeat(plan.col - length), new Pos(plan.startLine, length))
    const caret = new Pos(plan.startLine, plan.col)
    cm.ranges = [{ anchor: caret, head: new Pos(caret.line, caret.ch) }]
    cm.primary = 0
  }

  /** At Esc, once the first line holds the typing: repeats it. Returns whether it did. The caret goes to the block's top left, except after `c`. */
  finish(session: CmSession, host: HostEditor, entryText: string): boolean {
    const plan = this.plan
    this.plan = undefined
    if (!plan || !repeatBlockInsert(host, plan, entryText, plan.append)) return false
    session.load(host.snapshot())
    if (plan.keepCaret) return true
    const offset = session.cm.indexFromPos(new Pos(plan.startLine, plan.left))
    host.setCursor(offset)
    session.cm.setCursor(session.cm.posFromIndex(offset))
    return true
  }

  cancel() {
    this.plan = undefined
  }
}
