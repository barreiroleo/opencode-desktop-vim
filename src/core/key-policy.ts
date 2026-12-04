// Routing adapted from opencode-vim (MIT, Tarquinen), src/plugin.tsx (passThroughKey). See THIRD_PARTY_NOTICES.md.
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

const isCtrlChordForEngine = (key: Key) => key.ctrl && (key.key === "[" || key.key.toLowerCase() === "r")

/**
 * Whether the key is one the app or the browser keeps. Alt that produced a character is not, outside insert mode,
 * because the engine swallows it and so no text is typed. Alt chords without a character (Alt+ArrowLeft) pass.
 */
function isHostChord({ key, mode, enginePending }: KeyInput): boolean {
  if (key.meta) return true
  if (key.alt) return key.ctrl || mode === "insert" || !isPrintable(key.key)
  if (key.ctrl) return !isCtrlChordForEngine(key)
  if (key.key === "Tab") return key.shift || mode === "insert"
  return mode === "normal" && !enginePending && ARROWS.has(key.key)
}

/** With a suggestion popover open, the app owns navigation keys; `j`/`k` in normal mode move the selection. */
function popoverRoute(input: KeyInput): KeyRoute | undefined {
  if (!input.popoverOpen) return undefined
  const { key } = input.key
  if (POPOVER_KEYS.has(key)) return PASS
  if (input.mode !== "normal" || input.enginePending || input.key.ctrl) return undefined
  if (key === "j") return { kind: "dispatch", command: "suggestion.next" }
  if (key === "k") return { kind: "dispatch", command: "suggestion.previous" }
  return undefined
}

export function routeKey(input: KeyInput): KeyRoute {
  if (input.synthetic) return { kind: "ignore" }
  if (!input.enabled) return PASS
  if (input.composing || input.keyCode === IME_KEY_CODE) return PASS
  return popoverRoute(input) ?? (isHostChord(input) ? PASS : { kind: "engine" })
}
