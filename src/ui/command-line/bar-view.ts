import type { StatusView } from "../../core/status"

/** What the command-line bar shows. A line is split around the caret so the view can draw the block on one unit. */
export type BarView =
  | { kind: "line"; before: string; at: string; after: string }
  | { kind: "message"; text: string }

/** The command line being typed wins over a message. With neither, the bar is hidden. */
export function barView({ commandLine, message }: Pick<StatusView, "commandLine" | "message">): BarView | undefined {
  if (commandLine) {
    const { prefix, value, cursor } = commandLine
    return { kind: "line", before: prefix + value.slice(0, cursor), at: value.slice(cursor, cursor + 1), after: value.slice(cursor + 1) }
  }
  return message ? { kind: "message", text: message } : undefined
}
