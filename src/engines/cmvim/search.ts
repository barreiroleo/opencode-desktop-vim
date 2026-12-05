import { Pos } from "./pos"

export interface SearchHost {
  getLine(row: number): string
  lineCount(): number
  replaceRange(text: string, from: Pos, to: Pos): void
}

/** CM5 SearchCursor for regex queries, matching line by line. */
export function searchCursor(host: SearchHost, query: RegExp, start: Pos) {
  const re = new RegExp(query.source, query.flags.replace(/[gy]/g, "") + "g")
  let from = start
  let to = start
  let match: RegExpExecArray | null = null

  function forward(at: Pos): boolean {
    for (let line = at.line; line < host.lineCount(); line++) {
      re.lastIndex = line === at.line ? at.ch : 0
      const text = host.getLine(line)
      const found = re.exec(text)
      if (found) return hit(line, found)
    }
    return false
  }

  /**
   * The last match that starts before `at`, like Vim's `?`. CM5 asks for one that also ends before it, which skips
   * the match the caret is in the middle of.
   */
  function backward(at: Pos): boolean {
    for (let line = at.line; line >= 0; line--) {
      const text = host.getLine(line)
      // A wrapped search starts at `new Pos(lastLine)`, whose column is undefined: the whole line.
      const limit = line === at.line && Number.isFinite(at.ch) ? at.ch : Infinity
      let last: RegExpExecArray | null = null
      re.lastIndex = 0
      for (let m = re.exec(text); m && m.index < limit; m = re.exec(text)) {
        last = m
        if (!m[0].length) re.lastIndex++
      }
      if (last) return hit(line, last)
    }
    return false
  }

  function hit(line: number, found: RegExpExecArray): boolean {
    match = found
    from = new Pos(line, found.index)
    to = new Pos(line, found.index + found[0].length)
    return true
  }

  const find = (back?: boolean) => {
    const ok = back ? backward(from) : forward(to)
    return ok ? match : null
  }
  return {
    find,
    findNext: () => find(false),
    findPrevious: () => find(true),
    from: () => (match ? from : undefined),
    to: () => (match ? to : undefined),
    get match() { return match },
    replace(text: string) {
      if (!match) return
      host.replaceRange(text, from, to)
      to = new Pos(from.line, from.ch + text.length)
    },
  }
}

const OPENING = "([{<"
const CLOSING = ")]}>"

/** CM5 scanForBracket: scans from `pos` (inclusive when dir>0, from the char before it when dir<0) for the unmatched bracket. */
export function scanForBracket(text: string, offset: number, dir: 1 | -1, regex: RegExp = /[(){}[\]]/) {
  const stack: string[] = []
  const first = dir > 0 ? offset : offset - 1
  for (let i = first; i >= 0 && i < text.length; i += dir) {
    const ch = text[i]!
    if (!regex.test(ch)) continue
    const opening = OPENING.includes(ch)
    if (opening === dir > 0) stack.push(ch)
    else if (!stack.length) return { index: i, ch }
    else stack.pop()
  }
  return null
}

/** CM5 findMatchingBracket: the partner of the bracket at `pos`. */
export function matchingBracket(text: string, offset: number, regex?: RegExp): number | undefined {
  const ch = text[offset]
  if (!ch) return undefined
  const open = OPENING.indexOf(ch)
  const close = CLOSING.indexOf(ch)
  if (open < 0 && close < 0) return undefined
  const pair = open >= 0 ? `${ch}${CLOSING[open]}` : `${OPENING[close]}${ch}`
  const re = new RegExp(`[${pair.replace(/[\]\\^-]/g, "\\$&")}]`)
  if (regex && !regex.test(ch)) return undefined
  const found = scanForBracket(text, open >= 0 ? offset + 1 : offset, open >= 0 ? 1 : -1, re)
  return found?.index
}
