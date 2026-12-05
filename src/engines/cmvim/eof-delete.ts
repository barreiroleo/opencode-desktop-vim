import type { Vim } from "@replit/codemirror-vim-core"
import { Pos } from "./pos"
import type { CmSession } from "./session"

/**
 * Deleting whole lines through the end of the buffer. Neovim registers them as "two\n" and leaves no empty last line.
 * The core registers `dd` on the last line as "\ntwo", and `dk` or `Vkd` from it as "two\nthree" and leaves a trailing
 * line break behind. Both make `p` paste a wrong blank line.
 */
export class EofDelete {
  private dangling = false

  /** Must be hooked before anything else reads the registers, so they all see the Neovim text. */
  hook(Vim: Vim) {
    const controller = Vim.getRegisterController()
    const push = controller.pushText.bind(controller)
    controller.pushText = (name, operator, text, linewise, blockwise) => {
      if (operator === "delete" && linewise && text) {
        // dd on the last line: the core already removed the break before it. More lines, even after a blank one, did not.
        const lastLineOnly = text.startsWith("\n") && text.indexOf("\n", 1) === -1
        if (lastLineOnly) text = text.slice(1) + "\n"
        else if (!text.endsWith("\n")) {
          text += "\n"
          this.dangling = true
        }
      }
      push(name, operator, text, linewise, blockwise)
    }
  }

  /** After a key: drops the line break the delete left at the end and puts the caret on the new last line. */
  settle(session: CmSession) {
    if (!this.dangling) return
    this.dangling = false
    const { cm } = session
    if (!cm.text.endsWith("\n")) return
    const last = cm.lineCount() - 1
    cm.replaceRange("", new Pos(last - 1, cm.getLine(last - 1).length), new Pos(last, 0))
    const line = cm.getLine(last - 1)
    cm.setCursor(new Pos(last - 1, Math.max(0, line.search(/\S/))))
  }
}
