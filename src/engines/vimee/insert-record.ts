// Adapted from opencode-vim (MIT, Tarquinen), src/vim/vimee.ts (recordNativeChange). See THIRD_PARTY_NOTICES.md.
import type { VimContext } from "@vimee/core"
import { blockBounds } from "./block"

/** Where an insert started. Typing is native, so the engine only sees the text before and after. */
export interface InsertEntry {
  text: string
  cursor: number
  /** Keys of the command that entered insert mode, e.g. `c`, `i`, `w`. */
  keys: string[]
  /** The text before the command that entered insert mode, when that command changed it (`c`, `s`, `o`...). */
  origin?: string
  /** Set for a block `I`, `A` or `c`. `A` repeats its text on short lines too, padding them. `left` is the block's corner where `I` and `A` leave the caret. */
  block?: { append: boolean; left?: number }
}

/** The entry of the insert a command just started. An insert that was already running stays as it is. */
export function enterInsert(
  running: InsertEntry | undefined,
  ctx: Pick<VimContext, "pendingChange" | "blockInsert">,
  before: Pick<VimContext, "cursor" | "visualAnchor">,
  key: string,
  start: { text: string; cursor: number; origin?: string },
): InsertEntry {
  if (running) return running
  const block = ctx.blockInsert && before.visualAnchor && {
    append: key === "A",
    left: key === "c" ? undefined : blockBounds(before.cursor, before.visualAnchor).left,
  }
  return { ...start, keys: ctx.pendingChange, ...(block ? { block } : {}) }
}

const KEY_FOR_CHAR: Record<string, string> = { "\n": "Enter", "\t": "Tab" }

/** The keys that, typed in insert mode from `start`, turn `before` into `after`. */
export function typedKeys(before: string, after: string, start: number): string[] {
  let prefix = 0
  while (prefix < start && prefix < after.length && before[prefix] === after[prefix]) prefix++
  let suffix = 0
  while (
    suffix < before.length - start &&
    suffix < after.length - prefix &&
    before[before.length - suffix - 1] === after[after.length - suffix - 1]
  ) {
    suffix++
  }
  const keys: string[] = []
  for (let i = prefix; i < start; i++) keys.push("Backspace")
  for (let i = start; i < before.length - suffix; i++) keys.push("Delete")
  for (const char of after.slice(prefix, after.length - suffix)) keys.push(KEY_FOR_CHAR[char] ?? char)
  return keys
}

/** The key sequence `.` replays for a change that ended with typed text. */
export function changeWithInsert(entry: InsertEntry, finalText: string): string[] {
  const entering = entry.keys.length ? entry.keys : ["i"]
  return [...entering, ...typedKeys(entry.text, finalText, entry.cursor), "Escape"]
}
