import type { Key } from "../../core/ports"
import { graphemes } from "../../hosts/codec"

/** A key as vimee names it (`KeyboardEvent.key`), plus whether Ctrl was held. */
export interface VimKey {
  name: string
  ctrl: boolean
}

const NAMED = new Set([
  "Escape",
  "Enter",
  "Backspace",
  "Delete",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
])

/** Ex-line and search keys open vimee's command-line mode, which has no UI here. */
const COMMAND_LINE = new Set([":", "/", "?"])

/** `undefined` for keys the engine never handles (Alt/Meta chords, modifiers, Tab, F-keys, other Ctrl chords). */
export function toVimKey(key: Key): VimKey | undefined {
  if (key.alt || key.meta) return undefined
  if (key.ctrl) return ctrlKey(key.key)
  if (NAMED.has(key.key)) return { name: key.key, ctrl: false }
  return graphemes(key.key).length === 1 ? { name: key.key, ctrl: false } : undefined
}

function ctrlKey(name: string): VimKey | undefined {
  if (name === "[") return { name: "Escape", ctrl: false }
  return name.toLowerCase() === "r" ? { name: "r", ctrl: true } : undefined
}

export const isCommandLineKey = (name: string) => COMMAND_LINE.has(name)

export const isEscape = (key: VimKey) => key.name === "Escape"
