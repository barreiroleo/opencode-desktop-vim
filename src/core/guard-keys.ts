import type { HostEditor, Key, Selection, VimEngine } from "./ports"
import { visualEnds } from "./selection"

export const ESCAPE: Key = { key: "Escape", ctrl: false, alt: false, meta: false, shift: false }
export const plain = (key: string): Key => ({ ...ESCAPE, key })

/** Ctrl-[ is Esc. */
export const normalize = (key: Key): Key => (key.ctrl && key.key === "[" ? ESCAPE : key)

/** Shift alone does not make a chord. */
export const isChord = (key: Key) => key.ctrl || key.alt || key.meta

const COMMAND_NAMES = new Set(["Enter", "Escape", "Backspace"])

/** A character or one of the few named keys that take part in a Vim command. Modifiers and F-keys do not. */
export const isCommandKey = (key: Key) => COMMAND_NAMES.has(key.key) || [...key.key].length === 1

export const OLDEST_CHANGE = "Already at oldest change"
export const NEWEST_CHANGE = "Already at newest change"

/** A mouse selection becomes a visual selection, with the caret on the end the user dragged to. */
export function selectAsVisual(inner: VimEngine, selection: Selection, host: HostEditor) {
  const { anchor, head } = visualEnds(host.snapshot().text, selection)
  if (inner.mode() !== "normal" || inner.pending()) inner.handleKey(ESCAPE, host)
  host.setCursor(anchor)
  inner.focus(host)
  inner.handleKey(plain("v"), host)
  host.setCursor(head)
  inner.focus(host)
}
