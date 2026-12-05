import { Pos } from "./pos"
import type { CmSession } from "./session"

/** The command a `:` line runs, without its range. */
function commandName(line: string): string {
  const range = /^(?:\s|\d+|[%.$,;+-]|'[a-z<>]|\/(?:\\.|[^/])*\/)*/.exec(line)![0]
  return /^[a-z]*/.exec(line.slice(range.length))![0]
}

const abbreviates = (name: string, command: string) => name.length > 0 && command.startsWith(name)

/**
 * Where Neovim leaves the caret after `:d` and `:s`: on the first non-blank of the line the edit ended on.
 * The core leaves it where it was. `:d` registers its text like `dd`, so the caret of a delete through the
 * end of the buffer is settled by EofDelete instead.
 */
export class ExCaret {
  /** Runs right after the core executed a `:` line, before the edits reach the host. */
  settle(session: CmSession, line: string) {
    const name = commandName(line)
    if (!abbreviates(name, "delete") && !abbreviates(name, "substitute")) return
    const { cm } = session
    if (cm.text === session.baseline) return
    const end = cm.getLastEditEnd()
    const row = Math.min(end.line, cm.lastLine())
    cm.setCursor(new Pos(row, Math.max(0, cm.getLine(row).search(/\S/))))
  }
}
