// Adapted from opencode-vim (MIT, Tarquinen), src/vim/vimee.ts (recordNativeChange). See THIRD_PARTY_NOTICES.md.

/** Where an insert started. Typing is native, so the engine only sees the text before and after. */
export interface InsertEntry {
  text: string
  cursor: number
  /** Keys of the command that entered insert mode, e.g. `c`, `i`, `w`. */
  keys: string[]
  /** The text before the command that entered insert mode, when that command changed it (`c`, `s`, `o`...). */
  origin?: string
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
