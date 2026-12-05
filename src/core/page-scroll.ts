import type { Key } from "./ports"

/** Ctrl chords that scroll in Vim. Ctrl-E and Ctrl-Y scroll without moving the caret, which a prompt has no use for. */
export const SCROLL_CHORDS = new Set(["d", "u", "f", "b", "e", "y"])

export type PageMove = { lines: number } | "none"

/** The lines a scroll chord moves the caret by (negative is up), or `none` for chords that only scroll. */
export function pageMove(name: string, visibleLines: number): PageMove {
  const half = Math.max(1, Math.floor(visibleLines / 2))
  // Vim keeps two lines of context across a full page.
  const page = Math.max(1, visibleLines - 2)
  if (name === "d") return { lines: half }
  if (name === "u") return { lines: -half }
  if (name === "f") return { lines: page }
  if (name === "b") return { lines: -page }
  return "none"
}

export const isScrollChord = (key: Key) => key.ctrl && !key.alt && !key.meta && !key.shift && SCROLL_CHORDS.has(key.key.toLowerCase())

/** The offset `lines` lines away from `cursor`, in the same column or at the line end if it is shorter. */
export function moveLines(text: string, cursor: number, lines: number): number {
  const starts = [0]
  for (let i = text.indexOf("\n"); i !== -1; i = text.indexOf("\n", i + 1)) starts.push(i + 1)
  let line = 0
  while (line + 1 < starts.length && starts[line + 1]! <= cursor) line++
  const target = Math.max(0, Math.min(starts.length - 1, line + lines))
  const column = cursor - starts[line]!
  const end = target + 1 < starts.length ? starts[target + 1]! - 1 : text.length
  return Math.min(starts[target]! + column, end)
}
