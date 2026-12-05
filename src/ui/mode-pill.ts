import type { ComposerPillTone } from "@opencode/plugin/gui"
import type { Mode } from "../core/ports"
import type { StatusView } from "../core/status"

const LABELS: Record<Mode, string> = {
  insert: "INSERT",
  normal: "NORMAL",
  visual: "VISUAL",
  "visual-line": "VISUAL LINE",
  "visual-block": "VISUAL BLOCK",
}

/** The mode as Vim's mode line writes it. */
export const modeLabel = (mode: Mode) => `-- ${LABELS[mode]} --`

/** A message replaces the mode, as in Vim. Otherwise the mode, then the keys waiting for more (showcmd). */
export function pillLabel({ mode, keys, message, oneShot }: StatusView): string {
  if (message) return message
  const label = oneShot ? "-- (insert) --" : modeLabel(mode)
  return keys ? `${label} ${keys}` : label
}

export const pillTone = ({ mode, message }: StatusView): ComposerPillTone =>
  message ? "danger" : mode === "insert" ? "success" : "warning"
