import type { Selection } from "../../core/ports"
import type { CmSession } from "./session"
import { Pos } from "./pos"

/**
 * The selection a host paints for the visual mode, in encoded units: charwise as the core's own range (the head is
 * one past the cursor when it is not before the anchor, as a native selection excludes its end), linewise from the
 * start of the first line to the end of the last, on the side of the head. Visual block has none, since a native
 * selection is one contiguous range.
 */
export function visualSelection(session: CmSession): Selection | undefined {
  const { cm, vim } = session
  if (!vim.visualMode || vim.visualBlock) return undefined
  if (!vim.visualLine) {
    const { anchor, head } = cm.ranges[0]!
    return clamp(cm.text, { anchor: cm.indexFromPos(anchor), head: cm.indexFromPos(head) })
  }
  const { anchor, head } = vim.sel
  const start = (line: number) => cm.indexFromPos(new Pos(line, 0))
  const end = (line: number) => cm.indexFromPos(new Pos(line, cm.getLine(line).length))
  if (head.line >= anchor.line) return { anchor: start(anchor.line), head: end(head.line) }
  return { anchor: end(anchor.line), head: start(head.line) }
}

const clamp = (text: string, { anchor, head }: Selection): Selection => ({
  anchor: Math.min(anchor, text.length),
  head: Math.min(head, text.length),
})
