import { Pos, copyPos } from "./pos"
import { ShimBuffer } from "./shim-buffer"

export interface Range {
  anchor: Pos
  head: Pos
}

const compare = (a: Pos, b: Pos) => a.line - b.line || a.ch - b.ch
export const ordered = (r: Range): [Pos, Pos] => (compare(r.anchor, r.head) <= 0 ? [r.anchor, r.head] : [r.head, r.anchor])

/** The ranges of the shim. The primary one is the cursor, or the visual selection. */
export class ShimSelection extends ShimBuffer {
  virtualSelection: any = null
  inVirtualSelectionMode = false
  ranges: Range[] = [{ anchor: new Pos(0, 0), head: new Pos(0, 0) }]
  primary = 0

  getCursor(which: "head" | "anchor" | "start" | "end" = "head") {
    const range = this.ranges[this.primary]!
    if (which === "anchor") return copyPos(range.anchor)
    if (which === "head") return copyPos(range.head)
    return copyPos(ordered(range)[which === "start" ? 0 : 1])
  }

  setCursor(line: number | Pos, ch?: number) {
    const p = this.clipPos(typeof line === "number" ? new Pos(line, ch ?? 0) : line)
    this.ranges = [{ anchor: p, head: copyPos(p) }]
    this.primary = 0
    this.activity()
  }

  setSelection(anchor: Pos, head: Pos) {
    this.setSelections([{ anchor, head }], 0)
  }

  setSelections(ranges: Range[], primary?: number) {
    this.ranges = ranges.map((r) => ({ anchor: this.clipPos(r.anchor), head: this.clipPos(r.head) }))
    this.primary = primary ?? this.ranges.length - 1
    this.activity()
  }

  listSelections() {
    return this.ranges.map((r) => ({ anchor: copyPos(r.anchor), head: copyPos(r.head) }))
  }

  somethingSelected() {
    return this.ranges.some((r) => compare(r.anchor, r.head) !== 0)
  }

  getSelection() {
    return this.getSelections().join("\n")
  }

  getSelections() {
    return this.ranges.map((r) => this.getRange(r.anchor, r.head))
  }

  isInMultiSelectMode() {
    return this.ranges.length > 1
  }

  virtualSelectionMode() {
    return !!this.virtualSelection
  }

  /** Runs `fn` once per range, each as the only selection. Visual block uses it. */
  forEachSelection(fn: Function) {
    const result: Range[] = []
    for (const range of this.ranges) {
      this.ranges = [range]
      this.primary = 0
      this.virtualSelection = {}
      this.inVirtualSelectionMode = true
      fn()
      result.push(...this.ranges)
    }
    this.virtualSelection = null
    this.inVirtualSelectionMode = false
    this.ranges = result
    this.primary = result.length - 1
  }
}
