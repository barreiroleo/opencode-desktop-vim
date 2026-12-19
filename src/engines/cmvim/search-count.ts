import { Pos } from "./pos"

/** Vim stops counting at this many matches and shows `>999`. */
const MAX_COUNT = 999

export interface SearchSpot {
  /** The search went past the end (or start) of the text and continued at the other end. */
  wrapped: boolean
  /** 1-based index of the match the caret is on, if the caret is on the start of a match. */
  current?: number
  total: number
}

const before = (a: Pos, b: Pos) => a.line < b.line || (a.line === b.line && a.ch < b.ch)

/**
 * Calls `visit` for each match of `query`, line by line like the core's search cursor, until it answers `false`.
 * A match that is empty advances by one character, so the walk always ends.
 */
export function eachMatch(lines: string[], query: RegExp, visit: (line: number, start: number, length: number) => boolean | void) {
  const re = new RegExp(query.source, query.flags.replace(/[gy]/g, "") + "g")
  for (let line = 0; line < lines.length; line++) {
    const text = lines[line]
    re.lastIndex = 0
    for (let m = re.exec(text); m; m = re.exec(text)) {
      if (visit(line, m.index, m[0].length) === false) return
      if (!m[0].length) re.lastIndex++
    }
  }
}

/** The starts of the matches of `query`. */
function matchStarts(lines: string[], query: RegExp): Pos[] {
  const starts: Pos[] = []
  eachMatch(lines, query, (line, start) => void starts.push(new Pos(line, start)))
  return starts
}

/**
 * Where a search left the caret, as Vim's `W [2/5]` reports it. The core does not expose the match count or whether a
 * search wrapped, so both are derived from the text and the caret: a forward search wrapped if it did not move forward.
 */
export function searchSpot(lines: string[], query: RegExp, from: Pos, to: Pos, forward: boolean): SearchSpot {
  const starts = matchStarts(lines, query)
  const index = starts.findIndex((at) => at.line === to.line && at.ch === to.ch)
  const moved = forward ? before(from, to) : before(to, from)
  return { wrapped: !moved, current: index < 0 ? undefined : index + 1, total: starts.length }
}

const capped = (n: number) => (n > MAX_COUNT ? `>${MAX_COUNT}` : String(n))

/** The message line after a search: the pattern with its direction, `W` after a wrap and the `[current/total]` count. */
export function searchMessage(prefix: string, pattern: string, spot: SearchSpot): string {
  const count = spot.current ? ` [${capped(spot.current)}/${capped(spot.total)}]` : ""
  return `${prefix}${pattern}${spot.wrapped ? " W" : ""}${count}`
}
