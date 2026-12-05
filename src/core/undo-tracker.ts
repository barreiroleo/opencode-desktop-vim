import { minimalEdit, type Replacement } from "./diff"
import type { Snapshot } from "./ports"
import { undoCursor } from "./undo-cursor"

/** How many changes are remembered. Prompts are short, so this is more than a session needs. */
const MAX_CHANGES = 200

interface Position {
  line: number
  column: number
}

const lineStart = (text: string, offset: number) => text.lastIndexOf("\n", offset - 1) + 1
const lineOf = (text: string, offset: number) => text.slice(0, offset).split("\n").length - 1

function positionOf(text: string, offset: number): Position {
  return { line: lineOf(text, offset), column: offset - lineStart(text, offset) }
}

/** The offset of `position` in `text`, kept on a character of its line. */
function offsetOfPosition(text: string, { line, column }: Position): number {
  let start = 0
  for (let i = 0; i < line; i++) start = text.indexOf("\n", start) + 1
  const end = text.indexOf("\n", start)
  const length = (end === -1 ? text.length : end) - start
  return start + Math.max(0, Math.min(column, length - 1))
}

/** The first line the change touches. A change that starts at a line break begins on the next line. */
function firstChangedLine(before: string, now: string, edit: Replacement): number {
  const startsAtBreak = edit.text.startsWith("\n") || (edit.to > edit.from && before[edit.from] === "\n")
  const line = lineOf(now, edit.from) + (startsAtBreak ? 1 : 0)
  return Math.min(line, lineOf(now, now.length))
}

function firstNonBlank(text: string, line: number): number {
  const start = offsetOfPosition(text, { line, column: 0 })
  const end = text.indexOf("\n", start)
  const content = text.slice(start, end === -1 ? text.length : end)
  return start + Math.max(0, content.search(/\S/))
}

/**
 * Remembers where the caret was when each change began, so undo and redo can put it back like Vim does: on the
 * caret's old position when it is on the first changed line, else at the start of that line's text. A change is
 * found by its text, because the browser owns the undo history. Without a record, the start of the change is used.
 */
export class UndoTracker {
  /** Keyed by the text a change produced, and by the text it replaced: where the caret was before the change. */
  private readonly onUndo = new Map<string, Position>()
  private readonly onRedo = new Map<string, Position>()
  /** Where an insert began, for the change typing makes. */
  private insertStart: Snapshot | undefined

  /** A normal-mode command ran. `now` is the state after it. */
  afterCommand(before: Snapshot, now: Snapshot, entersInsert: boolean) {
    if (entersInsert) this.insertStart = before
    else this.record(before, now.text)
  }

  /** Insert mode was left. The whole insert becomes one change. */
  afterInsertKey(text: string) {
    if (!this.insertStart) return
    this.record(this.insertStart, text)
    this.insertStart = undefined
  }

  /** The caret an undo or redo leaves, or undefined when it changed nothing. */
  landing(kind: "u" | "r", before: Snapshot, now: Snapshot): number | undefined {
    const edit = minimalEdit(before.text, now.text)
    if (!edit) return undefined
    const saved = (kind === "u" ? this.onUndo : this.onRedo).get(before.text)
    if (!saved) return undoCursor(before.text, now.text, before.cursor)
    const line = firstChangedLine(before.text, now.text, edit)
    return saved.line === line ? offsetOfPosition(now.text, saved) : firstNonBlank(now.text, line)
  }

  private record(before: Snapshot, after: string) {
    if (before.text === after) return
    const position = positionOf(before.text, before.cursor)
    this.remember(this.onUndo, after, position)
    this.remember(this.onRedo, before.text, position)
  }

  private remember(map: Map<string, Position>, key: string, position: Position) {
    map.delete(key)
    map.set(key, position)
    if (map.size > MAX_CHANGES) map.delete(map.keys().next().value!)
  }
}
