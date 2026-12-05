import type { Key } from "./ports"

const MAX_SHOWN = 10

/** How a key shows in the pending keys: itself, or `^R` for a Ctrl chord. Keys with no such form show nothing. */
function label(key: Key): string {
  if (key.ctrl) return `^${key.key.toUpperCase()}`
  if (key.alt || key.meta) return ""
  return [...key.key].length === 1 ? key.key : ""
}

/** The keys of the command being typed, like Vim's showcmd. */
export class Showcmd {
  private typed: string[] = []

  add(key: Key) {
    const shown = label(key)
    if (shown) this.typed.push(shown)
  }

  clear() {
    this.typed = []
  }

  /** Only a count has been typed, so a command like `u` still takes it. */
  get countOnly(): boolean {
    return this.typed.every((key) => /^[0-9]$/.test(key))
  }

  text(): string {
    return this.typed.slice(-MAX_SHOWN).join("")
  }
}
