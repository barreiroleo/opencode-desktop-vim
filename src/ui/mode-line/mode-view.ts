import type { StatusMode, StatusView } from "../../core/status"

const LABELS: Record<StatusMode, string> = {
  insert: "INSERT",
  replace: "REPLACE",
  normal: "NORMAL",
  visual: "VISUAL",
  "visual-line": "VISUAL LINE",
  "visual-block": "VISUAL BLOCK",
}

/** What colours the stripe. The command line has its own, over whatever mode it was opened from. */
export type Tone = "insert" | "normal" | "visual" | "command"

export interface ModeView {
  tone: Tone
  text: string
}

/** The mode as Vim's mode line writes it. */
export const modeLabel = (mode: StatusMode) => `-- ${LABELS[mode]} --`

/** The mode, then the keys waiting for more (showcmd). Insert is suspended during Ctrl-O. */
export function modeText({ mode, keys, oneShot }: Pick<StatusView, "mode" | "keys" | "oneShot">): string {
  const label = oneShot ? "-- (insert) --" : modeLabel(mode)
  return keys ? `${label} ${keys}` : label
}

/** The chip's text: the mode's name without Vim's dashes, then the pending keys. */
export function chipText({ mode, keys, oneShot }: Pick<StatusView, "mode" | "keys" | "oneShot">): string {
  const name = oneShot ? "(insert)" : LABELS[mode]
  return keys ? `${name} ${keys}` : name
}

function toneOf({ mode, oneShot, commandLine }: StatusView): Tone {
  if (commandLine) return "command"
  if (oneShot) return "normal"
  if (mode === "replace") return "insert"
  return mode === "insert" || mode === "normal" ? mode : "visual"
}

export const modeView = (view: StatusView): ModeView => ({ tone: toneOf(view), text: chipText(view) })
