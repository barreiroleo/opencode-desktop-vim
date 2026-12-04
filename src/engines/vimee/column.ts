import type { CursorPosition, VimContext } from "@vimee/core"

const VERTICAL = new Set(["j", "k", "ArrowDown", "ArrowUp"])

/** Vim's remembered column for vertical motions, which vimee 0.3 lacks (`$` then `j` stays at the line end). */
export class ColumnMemory {
  private want: number | undefined

  reset() {
    this.want = undefined
  }

  /** The cursor after a key, with the remembered column applied to a plain vertical move. */
  apply(before: VimContext, key: string, after: CursorPosition, text: string): CursorPosition {
    const plain = before.phase === "idle" && before.operator === null
    if (!plain || !VERTICAL.has(key)) {
      this.want = plain && key === "$" ? Number.POSITIVE_INFINITY : undefined
      return after
    }
    this.want ??= before.cursor.col
    const length = text.split("\n")[after.line]?.length ?? 0
    return { line: after.line, col: Math.min(this.want, Math.max(0, length - 1)) }
  }
}
