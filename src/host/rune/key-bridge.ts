import type { Key } from "../../core/ports"

/** The fields of the host's ComposerKeyEvent that the plugin reads. `repeat` and `mod` carry nothing the engine uses. */
export interface RuneKeyEvent {
  key: string
  text?: string
  shift: boolean
  ctrl: boolean
  alt: boolean
  meta: boolean
  popoverOpen?: boolean
  bufferedWrites?: boolean
  anchor?: number
  focus?: number
}

const LETTER = /^[A-Za-z]$/

/** The host names the space bar "Space" for some sources and types " " for others. The engine only knows " ". */
function keyName(event: RuneKeyEvent): string {
  if (event.key === "Space") return " "
  // Ctrl chords arrive as commands, whose letter case follows Shift only in some hosts. The engine expects "r" for Ctrl-R.
  if ((event.ctrl || event.meta) && !event.shift && LETTER.test(event.key)) return event.key.toLowerCase()
  return event.key
}

export function toKey(event: RuneKeyEvent): Key {
  return { key: keyName(event), ctrl: !!event.ctrl, alt: !!event.alt, meta: !!event.meta, shift: !!event.shift }
}
