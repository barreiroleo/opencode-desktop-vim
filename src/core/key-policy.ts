// Routing adapted from opencode-vim (MIT, Tarquinen), src/plugin.tsx (passThroughKey). See THIRD_PARTY_NOTICES.md.
import { INSERT_CHORDS } from "./insert-chords"
import { isScrollChord } from "./page-scroll"
import type { HostCommand, Key, Mode } from "./ports"

export interface KeyInput {
  key: Key
  /** The event came from the host adapter itself. */
  synthetic: boolean
  /** `KeyboardEvent.isComposing`, or a composition the editor reported. */
  composing: boolean
  keyCode: number
  enabled: boolean
  mode: Mode
  enginePending: boolean
  /** The engine runs a command line (`:`, `/`, `?`), which edits with Ctrl chords of its own. */
  commandLine: boolean
  popoverOpen: boolean
}

export type KeyRoute =
  | { kind: "ignore" }
  | { kind: "passthrough" }
  | { kind: "dispatch"; command: HostCommand }
  | { kind: "engine" }

const IME_KEY_CODE = 229
const POPOVER_KEYS = new Set(["Escape", "Enter", "Tab", "ArrowUp", "ArrowDown"])
const ARROWS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"])
const PASS: KeyRoute = { kind: "passthrough" }

const isPrintable = (name: string) => [...name].length === 1

/** Insert-mode chords the guard owns: the editing ones and Ctrl-O. The browser or the app would take them otherwise. */
const isInsertChord = (key: Key) => !key.shift && (INSERT_CHORDS.has(key.key.toLowerCase()) || key.key.toLowerCase() === "o")

/**
 * Ctrl chords the engine owns. Ctrl-J is a line break in insert mode and `j` elsewhere (the app binds it to the
 * bottom panel). Ctrl-N/P are `j`/`k`, Ctrl-A/X increment and decrement, Ctrl-V is visual block and Ctrl-D/U/F/B/E/Y scroll, all outside insert mode, where the host keeps them.
 */
function isCtrlChordForEngine(key: Key, mode: Mode): boolean {
  if (!key.ctrl) return false
  const name = key.key.toLowerCase()
  if (key.key === "[" || name === "r" || name === "j") return true
  if (mode === "insert") return isInsertChord(key)
  if (key.shift) return false
  return ["n", "p", "a", "x", "v"].includes(name) || isScrollChord(key)
}

/** The vertical motion a key stands for, whether it is `j`/`k` or Ctrl-J/N/P. */
function verticalMotion({ key, ctrl, alt, meta }: Key): "j" | "k" | undefined {
  if (alt || meta) return undefined
  if (ctrl) return key === "j" || key === "n" ? "j" : key === "p" ? "k" : undefined
  return key === "j" || key === "k" ? key : undefined
}

/**
 * Whether the key is one the app or the browser keeps. Alt that produced a character is not, outside insert mode,
 * because the engine swallows it and so no text is typed. Alt chords without a character (Alt+ArrowLeft) pass.
 */
function isHostChord({ key, mode, enginePending, commandLine }: KeyInput): boolean {
  if (key.meta) return true
  if (key.alt) return key.ctrl || mode === "insert" || !isPrintable(key.key)
  if (key.ctrl) return !commandLine && !isCtrlChordForEngine(key, mode)
  if (key.key === "Tab") return key.shift || mode === "insert"
  return mode === "normal" && !enginePending && ARROWS.has(key.key)
}

/** With a suggestion popover open, the app owns navigation keys; `j`/`k` in normal mode move the selection. */
function popoverRoute(input: KeyInput): KeyRoute | undefined {
  if (!input.popoverOpen) return undefined
  const { key } = input.key
  if (POPOVER_KEYS.has(key)) return PASS
  if (input.mode !== "normal" || input.enginePending) return undefined
  const motion = verticalMotion(input.key)
  if (motion === "j") return { kind: "dispatch", command: "suggestion.next" }
  if (motion === "k") return { kind: "dispatch", command: "suggestion.previous" }
  return undefined
}

export function routeKey(input: KeyInput): KeyRoute {
  if (input.synthetic) return { kind: "ignore" }
  if (!input.enabled) return PASS
  if (input.composing || input.keyCode === IME_KEY_CODE) return PASS
  return popoverRoute(input) ?? (isHostChord(input) ? PASS : { kind: "engine" })
}
