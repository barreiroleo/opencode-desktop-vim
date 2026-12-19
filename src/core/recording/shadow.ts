import { Codec, graphemes } from "../codec"
import type { ViewPill } from "../key-result"
import type { Selection, Snapshot } from "../ports"

/** Text where one code unit is one unit of the engine: anything outside this set is its own unit, so offsets are the identity. */
const NEEDS_INDEX = /[\r\ud800-\udfff\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u200d\u20d0-\u20ff\ufe00-\ufe2f\ue000-\uf8ff]/

/** A state of the composer: real text, caret and pills. */
export interface ShadowState {
  text: string
  caret: number
  pills: readonly ViewPill[]
}

/**
 * The composer text as the host shows it (real UTF-16) next to the encoding the engine reads, where every
 * grapheme and every pill is one unit. Offsets of the real text go to units and back through `starts`.
 * Invariant: unit boundaries are grapheme and pill boundaries, so a real offset taken from a unit never cuts a pair or a pill.
 */
export class Shadow {
  private readonly codec = new Codec()
  private readonly pillKeys = new Map<string, object>()
  private text = ""
  private caret = 0
  private pills: ViewPill[] = []
  private encoded = ""
  /** Real offset of each unit, plus the end. Empty while the encoding is the identity. */
  private starts: number[] = []

  get real(): string {
    return this.text
  }

  get caretOffset(): number {
    return this.caret
  }

  state(): ShadowState {
    return { text: this.text, caret: this.caret, pills: this.pills }
  }

  load(state: ShadowState) {
    const same = state.text === this.text && samePills(state.pills, this.pills)
    this.text = state.text
    this.pills = state.pills.map((pill) => ({ ...pill }))
    this.caret = Math.max(0, Math.min(state.caret, state.text.length))
    if (!same) this.index()
  }

  snapshot(): Snapshot {
    return { text: this.encoded, cursor: this.toUnit(this.caret) }
  }

  /** A selection given as real offsets, in units. The head is the end that moved. */
  selection(anchor: number, head: number): Selection {
    return { anchor: this.toUnit(anchor), head: this.toUnit(head) }
  }

  /** A selection given in units, as real offsets. The focus is the end that moved. */
  realSelection({ anchor, head }: Selection): { anchor: number; focus: number } {
    return { anchor: this.toReal(anchor), focus: this.toReal(head) }
  }

  setCaret(unit: number) {
    this.caret = this.toReal(unit)
  }

  /** The real range of the unit range `[from, to)`. */
  range(from: number, to: number): [start: number, stop: number] {
    return [this.toReal(from), this.toReal(to)]
  }

  decode(text: string): string {
    return this.codec.decode(text)
  }

  encode(text: string): string {
    return this.codec.encode(text)
  }

  /** Replaces the real range, drops the pills it covers, shifts the later ones and puts the caret after the text. */
  splice(start: number, stop: number, inserted: string) {
    this.text = this.text.slice(0, start) + inserted + this.text.slice(stop)
    this.pills = this.pills.flatMap((pill) => shiftPill(pill, start, stop, inserted.length))
    this.caret = start + inserted.length
    this.index()
  }

  private index() {
    if (!this.pills.length && !NEEDS_INDEX.test(this.text)) {
      this.encoded = this.text
      this.starts = []
      return
    }
    const starts: number[] = []
    const parts: string[] = []
    let at = 0
    const take = (to: number) => {
      for (const part of graphemes(this.text.slice(at, to))) {
        starts.push(at)
        parts.push(this.codec.grapheme(part))
        at += part.length
      }
    }
    for (const pill of [...this.pills].sort((a, b) => a.start - b.start)) {
      take(pill.start)
      starts.push(at)
      parts.push(this.codec.pill(this.keyOf(pill.id), this.text.slice(pill.start, pill.stop)))
      at = pill.stop
    }
    take(this.text.length)
    starts.push(at)
    this.starts = starts
    this.encoded = parts.join("")
  }

  private keyOf(id: string): object {
    let key = this.pillKeys.get(id)
    if (!key) this.pillKeys.set(id, (key = {}))
    return key
  }

  private toReal(unit: number): number {
    if (!this.starts.length) return Math.max(0, Math.min(unit, this.text.length))
    return this.starts[Math.max(0, Math.min(unit, this.starts.length - 1))]!
  }

  /** The unit holding a real offset. An offset inside a grapheme or a pill belongs to it. */
  private toUnit(offset: number): number {
    if (!this.starts.length) return offset
    let low = 0
    let high = this.starts.length - 1
    while (low < high) {
      const mid = (low + high + 1) >> 1
      if (this.starts[mid]! <= offset) low = mid
      else high = mid - 1
    }
    return low
  }
}

function shiftPill(pill: ViewPill, start: number, stop: number, length: number): ViewPill[] {
  if (pill.stop <= start) return [pill]
  if (pill.start >= stop) return [{ ...pill, start: pill.start + length - (stop - start), stop: pill.stop + length - (stop - start) }]
  return []
}

function samePills(a: readonly ViewPill[], b: readonly ViewPill[]): boolean {
  return a.length === b.length && a.every((pill, i) => pill.start === b[i]!.start && pill.stop === b[i]!.stop && pill.id === b[i]!.id)
}
