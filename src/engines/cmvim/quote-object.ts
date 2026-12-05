import type { Pos } from "./pos"

/** Where the unescaped `quote` characters of a line are. */
function quotePositions(line: string, quote: string): number[] {
  const marks: number[] = []
  for (let i = 0; i < line.length; i++) {
    if (line[i] === "\\") i++
    else if (line[i] === quote) marks.push(i)
  }
  return marks
}

/**
 * The pair of quotes `a"` works on: the pair the caret is in or on, else the next pair on the line.
 * Which quote opens a string is decided from the start of the line, like Vim.
 */
function pairAt(marks: number[], ch: number): [number, number] | undefined {
  for (let i = 0; i + 1 < marks.length; i += 2) {
    if (ch <= marks[i + 1]!) return [marks[i]!, marks[i + 1]!]
  }
  return undefined
}

/**
 * `[from, to)` of `a"`, `a'` or `a\``: the quotes and the white space after the closing one, else the white space before the opening one.
 * Without `spaces` it is just the quotes.
 */
export function aroundQuote(line: string, ch: number, quote: string, spaces = true): [number, number] | undefined {
  const pair = pairAt(quotePositions(line, quote), ch)
  if (!pair) return undefined
  let [from, to] = [pair[0], pair[1] + 1]
  if (!spaces) return [from, to]
  const trailing = /^[ \t]*/.exec(line.slice(to))![0].length
  if (trailing) return [from, to + trailing]
  from -= /[ \t]*$/.exec(line.slice(0, from))![0].length
  return [from, to]
}

/** The motion form the core runs for a text object: the range, or nothing when the line has no pair. A visual head is inclusive. */
export function quoteMotion(line: string, head: Pos, quote: string, options: { visual?: boolean; spaces?: boolean } = {}): [Pos, Pos] | null {
  const range = aroundQuote(line, head.ch, quote, options.spaces)
  if (!range) return null
  return [{ ...head, ch: range[0] } as Pos, { ...head, ch: range[1] - (options.visual ? 1 : 0) } as Pos]
}
