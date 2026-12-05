import type { CmSession } from "./session"

const QUOTES = ['"', "'", "`"]

/** The size of the quoted text around `ch` for one quote character, if a pair of them encloses it. */
function enclosing(text: string, quote: string, ch: number): number | undefined {
  const marks = [...text].flatMap((c, i) => (c === quote ? [i] : []))
  for (let i = 0; i + 1 < marks.length; i += 2) {
    if (marks[i]! <= ch && ch <= marks[i + 1]!) return marks[i + 1]! - marks[i]!
  }
  return undefined
}

/**
 * `iq` and `aq` are the plugin's nearest-quote object: the quote character whose pair encloses the cursor most tightly.
 * Returns the key to send for `q` after `i` or `a`, or `q` itself when no quote encloses the cursor.
 */
export function quoteAlias(session: CmSession, name: string): string {
  const input = session.vim.inputState
  const after = input.keyBuffer.at(-1)
  session.flags.plainQuote = false
  if (name !== "q" || (after !== "i" && after !== "a") || !(input.operator || session.vim.visualMode)) return name
  const { line, ch } = session.cm.getCursor()
  const text = session.cm.getLine(line)
  const sizes = QUOTES.flatMap((quote) => {
    const size = enclosing(text, quote, ch)
    return size === undefined ? [] : [{ quote, size }]
  })
  const nearest = sizes.sort((a, b) => a.size - b.size)[0]?.quote
  session.flags.plainQuote = nearest !== undefined
  return nearest ?? name
}
