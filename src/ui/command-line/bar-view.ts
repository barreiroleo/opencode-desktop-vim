import type { StatusView } from "../../core/status"
import type { LineView } from "../line-view"

export type BarView = Exclude<LineView, { kind: "mode" }>

/** The command line being typed wins over a message, and a message over a notice. Without them, the bar is hidden. */
export function barView({ commandLine, message, notice }: Pick<StatusView, "commandLine" | "message" | "notice">): BarView | undefined {
  if (commandLine) {
    const { prefix, value, cursor } = commandLine
    return { kind: "line", before: prefix + value.slice(0, cursor), at: value.slice(cursor, cursor + 1), after: value.slice(cursor + 1) }
  }
  const text = message || notice
  return text ? { kind: "message", text } : undefined
}
