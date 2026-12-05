import { resetContext, type VimContext } from "@vimee/core"
import type { HostEditor, Snapshot } from "../../core/ports"
import { repeatBlockInsert } from "../../core/block-insert"
import { clampNormal, offsetOf, positionOf } from "./buffer"
import { changeWithInsert, type InsertEntry } from "./insert-record"
import { collapseChange } from "../../core/undo-group"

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

/** Where Esc puts the caret: one character back, or at the block's top-left corner after a block insert. */
function escapeCursor(snap: Snapshot, block: { startLine: number; left?: number } | undefined): number {
  if (block?.left !== undefined) return offsetOf(snap.text, { line: block.startLine, col: block.left })
  const moveLeft = snap.cursor > 0 && snap.text[snap.cursor - 1] !== "\n"
  return moveLeft ? snap.cursor - 1 : snap.cursor
}

/** Esc in insert mode: closes the typed change and returns to normal mode. */
export function leaveInsert(host: HostEditor, vim: VimContext, entry: InsertEntry | undefined): Landed {
  const block = vim.blockInsert && entry?.block ? { ...vim.blockInsert, ...entry.block } : undefined
  // A block insert is one undo step with the typing it repeats, and is not replayed by `.`.
  const insert = block && entry ? { ...entry, origin: entry.origin ?? entry.text } : entry
  if (block && entry) repeatBlockInsert(host, block, entry.text, block.append)
  if (insert?.origin !== undefined) collapseChange(host, insert.origin)
  const snap = host.snapshot()
  const lastChange = insert && !block ? changeWithInsert(insert, snap.text) : vim.lastChange
  const cursor = settleCursor(host, snap.text, snap.cursor, escapeCursor(snap, block))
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
