import { Pos } from "./pos"
import { matchingBracket, scanForBracket } from "./search"
import { ShimEvents } from "./shim-events"

/** Rows a page motion moves. The shim has no viewport. */
const PAGE_ROWS = 30

/** The text of the shim as lines, with CM5's position and offset conversions and its monospace geometry. */
export class ShimBuffer extends ShimEvents {
  text = ""
  protected lines = [""]

  load(text: string) {
    this.text = text
    this.lines = text.split("\n")
  }

  getValue() {
    return this.text
  }

  setValue(text: string) {
    this.load(text)
  }

  lineCount() {
    return this.lines.length
  }

  firstLine() {
    return 0
  }

  lastLine() {
    return this.lines.length - 1
  }

  getLine(row: number) {
    return this.lines[row] ?? ""
  }

  getLineHandle(row: number) {
    return { row, index: row }
  }

  getLineNumber(handle: { row: number }) {
    return handle.row
  }

  releaseLineHandles() {}

  /**
   * Positions past the last line go to its end, as the core relies on that to find the end of the buffer.
   * A charwise visual selection that reaches the end of a line (`v$`) ends one column past it, which stands for
   * the line break: Neovim selects it, so `v$d` joins the next line.
   */
  clipPos(p: Pos) {
    if (p.line > this.lines.length - 1) return new Pos(this.lines.length - 1, this.lines.at(-1)!.length)
    if (p.line < 0) return new Pos(0, 0)
    const length = this.lines[p.line]!.length
    if (p.ch === length + 1 && p.line < this.lines.length - 1 && this.selectsLineBreak()) return new Pos(p.line, p.ch)
    return new Pos(p.line, Math.max(0, Math.min(p.ch, length)))
  }

  private selectsLineBreak(): boolean {
    const vim = this.state.vim
    return !!vim?.visualMode && !vim.visualLine && !vim.visualBlock
  }

  indexFromPos(p: Pos) {
    const clipped = this.clipPos(p)
    let offset = clipped.ch
    for (let i = 0; i < clipped.line; i++) offset += this.lines[i]!.length + 1
    return offset
  }

  posFromIndex(offset: number) {
    let rest = Math.max(0, Math.min(offset, this.text.length))
    for (let line = 0; line < this.lines.length; line++) {
      const length = this.lines[line]!.length
      if (rest <= length) return new Pos(line, rest)
      rest -= length + 1
    }
    return new Pos(this.lines.length - 1, this.lines.at(-1)!.length)
  }

  getRange(start: Pos, end: Pos) {
    const a = this.indexFromPos(start)
    const b = this.indexFromPos(end)
    return this.text.slice(Math.min(a, b), Math.max(a, b))
  }

  // --- geometry: one cell per character and one row per line ---
  charCoords(p: Pos) {
    return { left: p.ch, top: p.line, bottom: p.line + 1 }
  }

  coordsChar(c: { left: number; top: number }) {
    return this.clipPos(new Pos(Math.round(c.top), Math.round(c.left)))
  }

  getScrollInfo() {
    return { left: 0, top: 0, height: this.lines.length, width: 80, clientHeight: PAGE_ROWS, clientWidth: 80 }
  }

  findPosV(start: Pos, amount: number, unit: "page" | "line", goal?: number) {
    const rows = unit === "page" ? amount * PAGE_ROWS : amount
    const line = Math.max(0, Math.min(this.lines.length - 1, start.line + rows))
    const ch = Math.min(goal ?? start.ch, this.lines[line]!.length)
    return Object.assign(new Pos(line, ch), { hitSide: start.line + rows !== line })
  }

  findMatchingBracket(pos: Pos, options?: { bracketRegex?: RegExp }) {
    const found = matchingBracket(this.text, this.indexFromPos(pos), options?.bracketRegex)
    return { to: found === undefined ? undefined : this.posFromIndex(found) }
  }

  scanForBracket(pos: Pos, dir: 1 | -1, _style: unknown, config?: { bracketRegex?: RegExp }) {
    const found = scanForBracket(this.text, this.indexFromPos(pos), dir, config?.bracketRegex)
    return found ? { pos: this.posFromIndex(found.index), ch: found.ch } : null
  }
}
