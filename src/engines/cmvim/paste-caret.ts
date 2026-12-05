import type { CmSession } from "./session"

interface PasteCommand {
  action?: string
  actionArgs?: { after?: boolean }
}

/**
 * `P` of text without a line break puts the caret after the pasted text in the core, and on its last character in Neovim.
 * The core cannot be asked what it did, so the engine recognizes the put by the edit it recorded.
 */
export class PasteCaret {
  private lastEdit: unknown

  before(session: CmSession) {
    this.lastEdit = session.vim.lastEditInputState
  }

  /** After a key: `dot` repeats the last edit without recording a new one. */
  settle(session: CmSession, dot: boolean) {
    const { vim, cm } = session
    const command = vim.lastEditActionCommand as PasteCommand | undefined
    const ran = dot || vim.lastEditInputState !== this.lastEdit
    if (!ran || vim.insertMode || vim.visualMode || command?.action !== "paste" || command.actionArgs?.after !== false) return
    const end = cm.getLastEditEnd()
    const caret = cm.getCursor()
    // Only a put that ended its edit at the caret: a linewise or multi-line put leaves it elsewhere.
    if (caret.line === end.line && caret.ch === end.ch && caret.ch > 0) cm.setCursor(caret.line, caret.ch - 1)
  }
}
