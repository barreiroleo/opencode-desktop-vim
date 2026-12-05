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
