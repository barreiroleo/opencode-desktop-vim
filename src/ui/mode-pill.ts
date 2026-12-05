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

/** The mode, then the keys waiting for more (showcmd). Messages and the command line have their own bar. */
export function pillLabel({ mode, keys, oneShot }: StatusView): string {
  const label = oneShot ? "-- (insert) --" : modeLabel(mode)
  return keys ? `${label} ${keys}` : label
}

export const pillTone = ({ mode }: StatusView): ComposerPillTone => (mode === "insert" ? "success" : "warning")
