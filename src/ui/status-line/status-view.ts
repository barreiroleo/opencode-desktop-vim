import type { Mode } from "../../core/ports"
import type { StatusView } from "../../core/status"

const LABELS: Record<Mode, string> = {
  insert: "INSERT",
  normal: "NORMAL",
  visual: "VISUAL",
  "visual-line": "VISUAL LINE",
  "visual-block": "VISUAL BLOCK",
}

/** What the status line shows. A line is split around the caret so the view can draw the block on one unit. */
export type BarView =
  | { kind: "line"; before: string; at: string; after: string }
  | { kind: "message"; text: string }
  | { kind: "mode"; text: string }

/** The mode as Vim's mode line writes it. */
export const modeLabel = (mode: Mode) => `-- ${LABELS[mode]} --`

/** The mode, then the keys waiting for more (showcmd). */
export function modeText({ mode, keys, oneShot }: Pick<StatusView, "mode" | "keys" | "oneShot">): string {
  const label = oneShot ? "-- (insert) --" : modeLabel(mode)
  return keys ? `${label} ${keys}` : label
}

/**
 * As in Vim, the command line being typed replaces the mode, and so does a message until it fades.
 * Without the mode indicator the line is empty when neither is showing.
 */
export function statusView(view: StatusView, showMode: boolean): BarView | undefined {
  const { commandLine, message } = view
  if (commandLine) {
    const { prefix, value, cursor } = commandLine
    return { kind: "line", before: prefix + value.slice(0, cursor), at: value.slice(cursor, cursor + 1), after: value.slice(cursor + 1) }
  }
  if (message) return { kind: "message", text: message }
  return showMode ? { kind: "mode", text: modeText(view) } : undefined
}
