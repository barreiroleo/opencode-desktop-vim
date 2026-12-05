import { Pos } from "./pos"
import type { CmShim } from "./shim"

const compare = (a: Pos, b: Pos) => a.line - b.line || a.ch - b.ch

/** Indents or dedents one line by the editor's indent unit. */
export function indentLine(cm: CmShim, line: number, more?: boolean) {
  const text = cm.getLine(line)
  const unit = " ".repeat(cm.options.indentUnit)
  const next = more === false ? text.replace(new RegExp(`^ {1,${unit.length}}|^\t`), "") : unit + text
  if (next !== text) cm.replaceRange(next, new Pos(line, 0), new Pos(line, text.length))
}

/** Indents or dedents the lines of the primary selection. */
export function indentSelection(cm: CmShim, more: boolean) {
  const { anchor, head } = cm.ranges[cm.primary]!
  const [from, to] = compare(anchor, head) <= 0 ? [anchor, head] : [head, anchor]
  // A selection that ends at column 0 of a later line does not touch that line.
  const last = to.ch === 0 && to.line > from.line ? to.line - 1 : to.line
  for (let line = from.line; line <= last; line++) indentLine(cm, line, more)
}
