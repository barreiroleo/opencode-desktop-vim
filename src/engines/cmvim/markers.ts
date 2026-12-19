import type { Pos } from "./pos"

/** Where an offset goes when `[from, to)` is replaced by `length` units. Offsets inside the range collapse to its start. */
export function shiftOffset(offset: number, from: number, to: number, length: number): number {
  if (offset < from) return offset
  if (offset <= to) return from + length
  return offset + length - (to - from)
}

/** A CM5 bookmark. It follows edits as an offset into the text. */
export class Marker {
  constructor(
    /** A closure, not the shim: psychoscript rejects the cycle shim -> markers -> marker -> shim. */
    private readonly posFromIndex: (offset: number) => Pos,
    readonly id: number,
    public offset: number | null,
    /** Which side an insertion exactly at the marker pushes it: negative stays before the text. */
    readonly assoc: number,
    /** A closure for the same reason: owner -> set -> marker -> owner is a cycle. */
    private readonly detach: (marker: Marker) => void,
  ) {}

  clear() {
    this.offset = null
    this.detach(this)
  }

  find() {
    return this.offset === null ? null : this.posFromIndex(this.offset)
  }

  update() {}
}

export class Markers {
  private readonly all = new Set<Marker>()
  private next = 0

  add(posFromIndex: (offset: number) => Pos, offset: number, assoc: number): Marker {
    const marker = new Marker(posFromIndex, this.next++, offset, assoc, (m) => this.remove(m))
    this.all.add(marker)
    return marker
  }

  remove(marker: Marker) {
    this.all.delete(marker)
  }

  /** Moves every marker through the replacement of `[from, to)` by `length` units. */
  shift(from: number, to: number, length: number) {
    for (const marker of this.all) {
      if (marker.offset === null) continue
      if (from === to && marker.offset === from) marker.offset = marker.assoc < 0 ? marker.offset : marker.offset + length
      else if (marker.offset >= to && marker.offset > from) marker.offset += length - (to - from)
      else if (marker.offset > from) marker.offset = from
    }
  }
}
