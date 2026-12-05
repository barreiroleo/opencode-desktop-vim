import type { Vim } from "@replit/codemirror-vim-core"
import { BlockPlan } from "./block-plan"
import { EofDelete } from "./eof-delete"
import { ExCaret } from "./ex-caret"
import { PasteCaret } from "./paste-caret"
import type { CmSession } from "./session"

/** What the engine fixes around a key where the core differs from Neovim and the key cannot be redefined (see motions.ts for those). */
export class Corrections {
  readonly block = new BlockPlan()
  private readonly pasteCaret = new PasteCaret()
  private readonly eofDelete = new EofDelete()
  private readonly exCaret = new ExCaret()

  install(Vim: Vim) {
    this.eofDelete.hook(Vim)
  }

  before(session: CmSession, name: string) {
    this.block.before(session, name)
    this.pasteCaret.before(session)
  }

  /** Right after the core ran the key, before its edits reach the host. */
  after(session: CmSession, name: string) {
    this.pasteCaret.settle(session, name === ".")
    this.block.begin(session)
  }

  /** Before the edits of a key or prompt reach the host. */
  beforeApply(session: CmSession) {
    this.eofDelete.settle(session)
  }

  /** The core ran a `:` line. */
  exLine(session: CmSession, line: string) {
    this.exCaret.settle(session, line)
  }
}
