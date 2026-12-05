import type { ComposerPillTone } from "@opencode/plugin/gui"
import type { Mode } from "../core/ports"

const LABELS: Record<Mode, string> = {
  insert: "INSERT",
  normal: "NORMAL",
  visual: "VISUAL",
  "visual-line": "VISUAL LINE",
  "visual-block": "VISUAL BLOCK",
}

export const modeLabel = (mode: Mode) => LABELS[mode]

export const modeTone = (mode: Mode): ComposerPillTone => (mode === "insert" ? "success" : "warning")
