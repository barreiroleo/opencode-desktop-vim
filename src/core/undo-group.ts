import type { HostEditor } from "./ports"
import { minimalEdit } from "./diff"

/** How many native undo steps a change may span. Beyond it the change stays as it is. */
export const MAX_UNDO_STEPS = 50

/**
 * A change like `ciwX<Esc>` is two native undo steps: the delete the engine made and the text typed natively.
 * Undoes back to `origin` and redoes the net difference as one replace, so a single undo reverts the whole change.
 * Returns whether it collapsed. When `origin` cannot be reached, or the net edit would lose a mention pill,
 * the text is left exactly as it was.
 */
export function collapseChange(host: HostEditor, origin: string): boolean {
  if (host.groupsUndoByDepth) return false
  const final = host.snapshot()
  const edit = minimalEdit(origin, final.text)
  if (!edit || host.encode(host.decode(edit.text)) !== edit.text) return false
  const steps = undoTo(host, origin)
  if (steps < 0) {
    redoAll(host, MAX_UNDO_STEPS, final.text)
    return false
  }
  host.replace(edit.from, edit.to, edit.text)
  host.setCursor(final.cursor)
  return true
}

/** Undoes until the text is `origin`. Returns the steps taken, or -1 if it was not reached. */
function undoTo(host: HostEditor, origin: string): number {
  for (let steps = 0; steps < MAX_UNDO_STEPS; steps++) {
    if (!host.undo()) return -1
    if (host.snapshot().text === origin) return steps + 1
  }
  return -1
}

function redoAll(host: HostEditor, limit: number, target: string) {
  for (let i = 0; i < limit && host.snapshot().text !== target; i++) if (!host.redo()) return
}
