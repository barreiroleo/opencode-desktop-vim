import type { StatusView } from "../../core/status"
import type { LineView } from "../line-parts"

export type BarView = Exclude<LineView, { kind: "mode" }>

/** The command line being typed wins over a message. With neither, the bar is hidden. */
export function barView({ commandLine, message }: Pick<StatusView, "commandLine" | "message">): BarView | undefined {
  if (commandLine) {
    const { prefix, value, cursor } = commandLine
    return { kind: "line", before: prefix + value.slice(0, cursor), at: value.slice(cursor, cursor + 1), after: value.slice(cursor + 1) }
  }
  return message ? { kind: "message", text: message } : undefined
}
