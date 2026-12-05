import type { Vim } from "@replit/codemirror-vim-core"
import type { Span } from "../../core/ports"
import { YankFlash, type Schedule } from "../../core/yank-flash"
import { selectionSpans } from "./overlay-draw"
import type { CmSession } from "./session"

interface Yanked {
  text: string
  linewise: boolean
}

/** What a yank highlights briefly. The core reports the yanked text, the engine works out where it was. */
export class CmYankFlash {
  readonly flash: YankFlash
  private yanked: Yanked | undefined
  private selection: Span[] = []

  constructor(onEnd: () => void, schedule?: Schedule) {
    this.flash = new YankFlash(onEnd, schedule)
  }

  /** Listens to every register write of a yank, whichever register it names. */
  hook(Vim: Vim) {
    const controller = Vim.getRegisterController()
    const push = controller.pushText.bind(controller)
    controller.pushText = (name, operator, text, linewise, blockwise) => {
      push(name, operator, text, linewise, blockwise)
      if (operator === "yank" && text) this.yanked = { text, linewise: !!linewise }
    }
  }

  /** Before a key runs, keeps what a visual selection covers: a visual `y` flashes it. */
  before(session: CmSession) {
    this.yanked = undefined
    this.selection = session.vim.visualMode ? selectionSpans(session, session.mode()) : []
  }

  /** After a key ran: starts the flash if it was a yank. */
  after(session: CmSession) {
    const yanked = this.yanked
    this.yanked = undefined
    if (!yanked) return
    const spans = this.selection.length ? this.selection : this.spansAtCursor(session, yanked)
    if (spans.length) this.flash.start(spans)
  }

  /** An operator yank leaves the caret at the start of what it yanked. */
  private spansAtCursor(session: CmSession, { text, linewise }: Yanked): Span[] {
    const { cm } = session
    const cursor = cm.getCursor()
    if (!linewise) {
      const from = cm.indexFromPos(cursor)
      return [[from, Math.min(from + text.length, cm.text.length)]]
    }
    const last = Math.min(cursor.line + text.split("\n").length - (text.endsWith("\n") ? 2 : 1), cm.lineCount() - 1)
    const from = cm.indexFromPos({ line: cursor.line, ch: 0 } as never)
    const end = cm.indexFromPos({ line: last, ch: cm.getLine(last).length } as never)
    return [[from, Math.min(end + 1, cm.text.length)]]
  }
}
