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

const CTRL_CHORDS = new Set(["r", "j", "n", "p", "v"])

function ctrlKey(name: string): VimKey | undefined {
  if (name === "[") return { name: "Escape", ctrl: false }
  const lower = name.toLowerCase()
  return CTRL_CHORDS.has(lower) ? { name: lower, ctrl: true } : undefined
}

const VERTICAL_CHORDS: Record<string, string> = { j: "j", n: "j", p: "k" }

/** Ctrl-J/N/P are `j`/`k` outside insert mode. */
export function asMotion(key: VimKey): VimKey {
  const motion = key.ctrl ? VERTICAL_CHORDS[key.name] : undefined
  return motion ? { name: motion, ctrl: false } : key
}

export const isLineBreakChord = (key: VimKey) => key.ctrl && key.name === "j"

/** Phases where the next key is an argument (`f/`, `r/`, `"/`), even when it is a command-line key. */
const ARGUMENT_PHASES = new Set<string>(["char-pending", "register-pending", "mark-pending", "jump-mark-pending"])

export const isCommandLineKey = (name: string, phase: string) => COMMAND_LINE.has(name) && !ARGUMENT_PHASES.has(phase)

export const isEscape = (key: VimKey) => key.name === "Escape"

export const isVisualBlockChord = (key: VimKey) => key.ctrl && key.name === "v"

/** Alt+character outside insert mode must not type its character, and has no command. */
export function swallowsText(key: Key, mode: string): boolean {
  return key.alt && !key.ctrl && !key.meta && graphemes(key.key).length === 1 && mode !== "insert"
}
