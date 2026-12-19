// Grapheme codec adapted from opencode-vim (MIT, Tarquinen), src/vim/graphemes.ts. See THIRD_PARTY_NOTICES.md.

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" })

const PUA_START = 0xe000
const PUA_END = 0xf8ff
const REPLACEMENT = "�"

const isPrivateUse = (code: number) => code >= PUA_START && code <= PUA_END

/** Splits text into graphemes. */
export function graphemes(text: string): string[] {
  return Array.from(segmenter.segment(text), (part) => part.segment)
}

/**
 * Maps graphemes and mention pills to single private-use characters, so one string index is one caret unit.
 * The dictionary is shared by all snapshots of an editor, so characters stay stable across edits.
 */
export class Codec {
  private readonly byGrapheme = new Map<string, string>()
  private readonly byPill = new WeakMap<object, string>()
  private readonly decoded = new Map<string, string>()
  private next = PUA_START

  /** One unit for a grapheme. Single code units pass through, unless they collide with the private-use range. */
  grapheme(segment: string): string {
    if (segment.length === 1 && !isPrivateUse(segment.charCodeAt(0))) return segment
    const known = this.byGrapheme.get(segment)
    if (known) return known
    const token = this.allocate(segment)
    this.byGrapheme.set(segment, token)
    return token
  }

  /** One stable unit per pill identity (its DOM element). Decodes to the pill's label. */
  pill(key: object, label: string): string {
    const known = this.byPill.get(key)
    if (known) {
      this.decoded.set(known, label)
      return known
    }
    const token = this.allocate(label)
    this.byPill.set(key, token)
    return token
  }

  encode(text: string): string {
    return graphemes(text).map((segment) => this.grapheme(segment)).join("")
  }

  /** Back to real text. Pills become their label, since a pill cannot be rebuilt from text. */
  decode(text: string): string {
    let result = ""
    for (const char of text) result += this.decoded.get(char) ?? char
    return result
  }

  private allocate(value: string): string {
    if (this.next > PUA_END) return REPLACEMENT
    const token = String.fromCharCode(this.next++)
    this.decoded.set(token, value)
    return token
  }
}
