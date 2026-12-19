// A small pure grapheme splitter, because the Psychoscript runtime has no Intl.Segmenter.
// It covers what composer text contains: surrogate pairs, combining marks, variation selectors, emoji modifiers,
// tags, ZWJ sequences, flags and CRLF. Hangul jamo sequences and Indic conjuncts are not joined.

const ZWJ = 0x200d
const CR = 0x0d
const LF = 0x0a

const inRange = (cp: number, from: number, to: number) => cp >= from && cp <= to

/** Code points that attach to the grapheme before them. */
const isExtend = (cp: number) =>
  inRange(cp, 0x300, 0x36f) || // combining diacritical marks
  inRange(cp, 0x1ab0, 0x1aff) ||
  inRange(cp, 0x1dc0, 0x1dff) ||
  inRange(cp, 0x20d0, 0x20ff) ||
  inRange(cp, 0xfe00, 0xfe0f) || // variation selectors
  inRange(cp, 0xfe20, 0xfe2f) ||
  inRange(cp, 0x1f3fb, 0x1f3ff) || // emoji skin tones
  inRange(cp, 0xe0020, 0xe007f) || // tags
  inRange(cp, 0xe0100, 0xe01ef) // variation selectors supplement

const isRegionalIndicator = (cp: number) => inRange(cp, 0x1f1e6, 0x1f1ff)

const unitLength = (cp: number) => (cp > 0xffff ? 2 : 1)

/** Index after the extending code points, and the ZWJ sequences, that follow `from`. */
function skipExtending(text: string, from: number): number {
  let i = from
  while (i < text.length) {
    const cp = text.codePointAt(i)!
    if (cp === ZWJ) {
      i++
      // A ZWJ joins the next pictographic character, which is never ASCII or Latin-1.
      const next = text.codePointAt(i)
      if (next !== undefined && next > 0xff) i += unitLength(next)
    } else if (isExtend(cp)) i += unitLength(cp)
    else break
  }
  return i
}

/** Index after the grapheme that starts at `start`. */
function graphemeEnd(text: string, start: number): number {
  const cp = text.codePointAt(start)!
  const next = start + unitLength(cp)
  if (cp === CR && text.charCodeAt(next) === LF) return next + 1
  if (isRegionalIndicator(cp) && isRegionalIndicator(text.codePointAt(next) ?? 0)) return skipExtending(text, next + 2)
  return skipExtending(text, next)
}

/** Splits text into graphemes. */
export function graphemes(text: string): string[] {
  const parts: string[] = []
  let start = 0
  while (start < text.length) {
    const end = graphemeEnd(text, start)
    parts.push(text.slice(start, end))
    start = end
  }
  return parts
}
