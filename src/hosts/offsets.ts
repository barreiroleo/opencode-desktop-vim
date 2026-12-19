import { Codec, graphemes } from "../core/codec"

const ZWSP = "​"

/** A DOM boundary point, as used by Range. */
export interface Point {
  node: Node
  offset: number
}

/**
 * One caret unit: a grapheme of a text node (`start`/`end` are indices into its data, zero-width spaces
 * excluded from counting but kept inside the span), or an atomic `<br>` / mention pill (indices unused).
 * Text, `<br>` and pills nested in unknown elements are units too, like the app's parser reads them.
 */
export interface Unit {
  char: string
  node: Node
  start: number
  end: number
  atomic: boolean
}

/** The editor read as a flat run of units, like the app's parser: text, `<br>` and pills, also inside unknown elements. */
export interface Model {
  editor: HTMLElement
  text: string
  units: Unit[]
  /** Index of the first unit at or after each top-level child. */
  firstUnit: Map<Node, number>
  /** How many units each top-level child holds. */
  unitCount: Map<Node, number>
}

export function readModel(editor: HTMLElement, codec: Codec): Model {
  const units: Unit[] = []
  const firstUnit = new Map<Node, number>()
  const unitCount = new Map<Node, number>()
  for (const child of Array.from(editor.childNodes)) {
    const first = units.length
    collectUnits(child, codec, units)
    firstUnit.set(child, first)
    unitCount.set(child, units.length - first)
  }
  if (isBlank(units)) units.length = 0
  return { editor, text: units.map((unit) => unit.char).join(""), units, firstUnit, unitCount }
}

/**
 * An editor holding nothing but line breaks (and zero-width spaces, already skipped) is empty, like the app's parser
 * reads it. Browsers leave a lone `<br>` or newline behind after the text is cleared.
 */
const isBlank = (units: Unit[]) => units.length > 0 && units.every((unit) => unit.char === "\n")

function collectUnits(node: Node, codec: Codec, units: Unit[]) {
  if (node instanceof Text) units.push(...textUnits(node, codec))
  else if (node instanceof HTMLElement) {
    if (node.tagName === "BR") units.push(atom("\n", node))
    else if (node.dataset.mention) units.push(atom(codec.pill(node, node.textContent ?? ""), node))
    else for (const child of Array.from(node.childNodes)) collectUnits(child, codec, units)
  }
}

const atom = (char: string, node: Node): Unit => ({ char, node, start: 0, end: 0, atomic: true })

function textUnits(node: Text, codec: Codec): Unit[] {
  // Index of each non-ZWSP code unit in the node's data.
  const domIndex: number[] = []
  let stripped = ""
  for (let i = 0; i < node.data.length; i++) {
    if (node.data[i] === ZWSP) continue
    domIndex.push(i)
    stripped += node.data[i]
  }
  const units: Unit[] = []
  let at = 0
  for (const segment of graphemes(stripped)) {
    const start = domIndex[at]!
    const end = domIndex[at + segment.length - 1]! + 1
    units.push({ char: codec.grapheme(segment), node, start, end, atomic: false })
    at += segment.length
  }
  return units
}

const indexIn = (parent: Node, child: Node) => Array.prototype.indexOf.call(parent.childNodes, child) as number

function before(unit: Unit): Point {
  const parent = unit.node.parentNode!
  return unit.atomic ? { node: parent, offset: indexIn(parent, unit.node) } : { node: unit.node, offset: unit.start }
}

function after(unit: Unit): Point {
  const parent = unit.node.parentNode!
  return unit.atomic ? { node: parent, offset: indexIn(parent, unit.node) + 1 } : { node: unit.node, offset: unit.end }
}

/** Where a collapsed caret at `offset` goes, following the app's setCursorPosition: after a `<br>` it enters the next text. */
export function caretPoint(model: Model, offset: number): Point {
  const prev = model.units[offset - 1]
  const next = model.units[offset]
  if (prev && !prev.atomic) return after(prev)
  if (prev && prev.char === "\n" && next && !next.atomic) return before(next)
  if (prev) return after(prev)
  return next ? before(next) : { node: model.editor, offset: 0 }
}

/**
 * The DOM span of units [from, to). Offsets are unit indices, so the span can never split a grapheme or a pill.
 * An empty span is the collapsed caret.
 */
export function planRange(model: Model, from: number, to: number): { start: Point; end: Point } {
  const count = model.units.length
  const a = Math.min(Math.max(from, 0), count)
  const b = Math.min(Math.max(to, a), count)
  if (a === b) return { start: caretPoint(model, a), end: caretPoint(model, a) }
  return { start: before(model.units[a]!), end: after(model.units[b - 1]!) }
}

/**
 * The unit offset of a DOM point, counted like the app's getCursorPosition: zero-width spaces are skipped, and a
 * point on or inside a pill or `<br>` sits before it (offset 0) or after it. `undefined` when outside the editor.
 */
export function offsetOfPoint(model: Model, node: Node, offset: number): number | undefined {
  if (node === model.editor) {
    const child = model.editor.childNodes[offset]
    return child ? model.firstUnit.get(child) : model.units.length
  }
  const top = topLevelAncestor(model.editor, node)
  if (!top) return undefined
  const base = model.firstUnit.get(top) ?? 0
  if (top instanceof Text) return base + unitsEndingBefore(model.units, base, top, offset)
  return base + (offset > 0 ? (model.unitCount.get(top) ?? 0) : 0)
}

function topLevelAncestor(editor: HTMLElement, node: Node): Node | undefined {
  let current: Node | null = node
  while (current && current.parentNode !== editor) current = current.parentNode
  return current ?? undefined
}

function unitsEndingBefore(units: Unit[], base: number, node: Node, offset: number): number {
  let count = 0
  while (units[base + count]?.node === node && units[base + count]!.end <= offset) count++
  return count
}
