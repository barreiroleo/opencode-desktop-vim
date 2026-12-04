import { resetContext, type VimContext } from "@vimee/core"
import type { HostEditor } from "../../core/ports"
import { clampNormal, positionOf } from "./buffer"
import { changeWithInsert, type InsertEntry } from "./insert-record"
import { collapseChange } from "./undo-group"

/** The engine state a host-driven step leaves behind. */
export interface Landed {
  vim: VimContext
  cursor: number
  text: string
}

/** Moves the host caret from `current` to `wanted`, kept within normal-mode bounds, and returns where it ended up. */
function settleCursor(host: HostEditor, text: string, current: number, wanted: number): number {
  const cursor = clampNormal(text, wanted)
  if (cursor !== current) host.setCursor(cursor)
  return cursor
}

/** Esc in insert mode: closes the typed change, steps the caret back one character and returns to normal mode. */
export function leaveInsert(host: HostEditor, vim: VimContext, insert: InsertEntry | undefined): Landed {
  if (insert?.origin !== undefined) collapseChange(host, insert.origin)
  const snap = host.snapshot()
  const lastChange = insert ? changeWithInsert(insert, snap.text) : vim.lastChange
  const moveLeft = snap.cursor > 0 && snap.text[snap.cursor - 1] !== "\n"
  const cursor = settleCursor(host, snap.text, snap.cursor, moveLeft ? snap.cursor - 1 : snap.cursor)
  const next = {
    ...resetContext(vim),
    mode: "normal" as const,
    cursor: positionOf(snap.text, cursor),
    lastChange,
    pendingChange: [],
  }
  return { vim: next, cursor, text: snap.text }
}

/** `u` / Ctrl-r with the vim count, through the host's native history. */
export function undoRedo(host: HostEditor, vim: VimContext, redo: boolean): Landed {
  for (let count = vim.count || 1; count > 0; count--) {
    if (!(redo ? host.redo() : host.undo())) break
  }
  const snap = host.snapshot()
  const cursor = settleCursor(host, snap.text, snap.cursor, snap.cursor)
  return { vim: { ...resetContext(vim), cursor: positionOf(snap.text, cursor) }, cursor, text: snap.text }
}
