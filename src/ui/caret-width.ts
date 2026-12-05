const FALLBACK_WIDTH_EM = 0.6

/** The block caret is at least as wide as the `0` glyph (CSS `1ch`), so thin glyphs and spaces still show a block. */
export const blockWidth = (glyph: number, ch: number): number => Math.max(glyph, ch)

const measured = new Map<string, number>()

/** The width of `1ch` in the editor's font, or 0.6em where the browser cannot measure text. */
export function characterWidth(style: Pick<CSSStyleDeclaration, "font" | "fontSize">, doc: Document): number {
  const fallback = (parseFloat(style.fontSize) || 14) * FALLBACK_WIDTH_EM
  if (!style.font) return fallback
  const known = measured.get(style.font)
  if (known) return known
  const context = doc.createElement("canvas").getContext?.("2d")
  if (!context) return fallback
  context.font = style.font
  const width = context.measureText("0").width || fallback
  measured.set(style.font, width)
  return width
}
