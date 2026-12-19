import type { CommandLineView, Span } from "../../core/ports"
import { Pos } from "./pos"
import { eachMatch } from "./search-count"
import type { CmSession } from "./session"

/** The most matches painted. A text with more shows the first ones. */
export const MAX_HIGHLIGHTS = 500

const SEARCH_KEYS = new Set(["n", "N", "*", "#"])

/** `:noh` up to `:nohlsearch`. */
const NOH = /^[\s:]*noh(?:l(?:s(?:e(?:a(?:r(?:c(?:h)?)?)?)?)?)?)?\s*$/

/** What a key was before it ran, to tell afterwards whether it searched. */
export interface SearchKey {
  /** A `*` or `#` needs something under or after the caret to search for. */
  word: boolean
}

const queryOf = (session: CmSession): RegExp | undefined => session.vim.searchState_?.getQuery() || undefined

/**
 * The matches of the core's current search, as spans of the shim's text, while they are on (Vim's `hlsearch`).
 *
 * - A submitted `/` or `?` and a real `n`, `N`, `*` or `#` turn them on. `:noh` turns them off but keeps the query.
 * - While a `/` or `?` prompt is open, the matches of what is typed show. The core already updates its query on each
 *   edit, so Esc puts back the query and the on/off state from before the prompt.
 */
export class SearchHighlight {
  private on = false
  /** What the open prompt replaced, to put back if it is cancelled. */
  private saved: { query: RegExp | undefined; on: boolean } | undefined
  private cache: { text: string; source: string; flags: string; spans: Span[] } | undefined

  /** Before a key runs. Undefined for a key that cannot be a search. */
  before(session: CmSession, name: string): SearchKey | undefined {
    const input = session.vim.inputState
    // A `n` that follows `f`, `r`, `"` or `g` is an argument, not a search.
    if (!SEARCH_KEYS.has(name) || input.keyBuffer.length || input.registerName) return undefined
    const { line, ch } = session.cm.getCursor()
    return { word: /\S/.test(session.cm.getLine(line).slice(ch)) }
  }

  /** After a key ran. */
  after(session: CmSession, name: string, key: SearchKey | undefined) {
    if (!key) return
    if (!queryOf(session)) return
    if (name === "n" || name === "N" || key.word) this.on = true
  }

  /** A prompt opened. `/` and `?` start showing what is typed. */
  opened(session: CmSession, line: CommandLineView | undefined) {
    if (this.saved || !line || (line.prefix !== "/" && line.prefix !== "?")) return
    this.saved = { query: queryOf(session), on: this.on }
  }

  /** A prompt ended without being submitted. */
  cancelled(session: CmSession) {
    const { saved } = this
    this.saved = undefined
    if (!saved) return
    // The core's query is typed as a string or a regex, and it holds null before the first search.
    session.vim.searchState_?.setQuery(saved.query as never)
    this.on = saved.on
  }

  /** A prompt was submitted and the core ran it. */
  submitted(session: CmSession, prefix: string, value: string) {
    this.saved = undefined
    if ((prefix === "/" || prefix === "?") && queryOf(session)) this.on = true
    if (prefix === ":" && NOH.test(value)) this.on = false
  }

  /** The spans to paint, empty when off. */
  spans(session: CmSession, line: CommandLineView | undefined): readonly Span[] {
    const previewing = this.saved && line && (line.prefix === "/" || line.prefix === "?")
    if (previewing ? !line.value : !this.on) return []
    const query = queryOf(session)
    return query ? this.find(session, query) : []
  }

  private find(session: CmSession, query: RegExp): Span[] {
    const { cm } = session
    const { text } = cm
    const { source, flags } = query
    const hit = this.cache
    if (hit && hit.text === text && hit.source === source && hit.flags === flags) return hit.spans
    const lines = Array.from({ length: cm.lineCount() }, (_, line) => cm.getLine(line))
    const spans: Span[] = []
    eachMatch(lines, query, (line, start, length) => {
      if (!length) return
      const from = cm.indexFromPos(new Pos(line, start))
      spans.push([from, from + length])
      return spans.length < MAX_HIGHLIGHTS
    })
    this.cache = { text, source, flags, spans }
    return spans
  }
}
