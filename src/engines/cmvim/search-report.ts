import type { CmSession } from "./session"
import { Pos, copyPos } from "./pos"
import { searchMessage, searchSpot } from "./search-count"

/**
 * What Vim leaves in the message line after a search: the pattern with its direction, `W` if it wrapped and the
 * `[current/total]` count. It is built here because the core only says when a search missed.
 */
export class SearchReport {
  /** The last typed pattern. `*` and `#` set one the core keeps in its own syntax, so it is forgotten. */
  private last: { pattern: string; forward: boolean } | undefined
  private from = new Pos(0, 0)

  /** Remembers where the caret was before a key, which is where a search starts. */
  before(session: CmSession, name: string) {
    this.from = copyPos(session.cm.getCursor())
    if (name === "*" || name === "#") this.last = undefined
  }

  /** After `n` or `N`, unless the core already said something. */
  after(session: CmSession, name: string, spoke: boolean): string | undefined {
    if ((name !== "n" && name !== "N") || spoke || !this.last) return undefined
    const forward = this.last.forward === (name === "n")
    return this.report(session, this.last.pattern, forward)
  }

  /** After a `/` or `?` prompt ran. Other prompts and searches that missed say nothing. */
  submitted(session: CmSession, prefix: string, value: string, spoke: boolean): string | undefined {
    if ((prefix !== "/" && prefix !== "?") || !value) return undefined
    this.last = { pattern: value, forward: prefix === "/" }
    return spoke ? undefined : this.report(session, value, this.last.forward)
  }

  private report(session: CmSession, pattern: string, forward: boolean): string | undefined {
    const query = session.vim.searchState_?.getQuery()
    if (!query) return undefined
    const { cm } = session
    const lines = Array.from({ length: cm.lineCount() }, (_, line) => cm.getLine(line))
    const spot = searchSpot(lines, query, this.from, cm.getCursor(), forward)
    return searchMessage(forward ? "/" : "?", pattern, spot)
  }
}
