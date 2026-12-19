import type { LineView } from "./line-view"

export type { LineView }

const BLANK = "\u00a0"

function span(doc: Document, prefix: string, kind: "text" | "caret", text: string): HTMLElement {
  const el = doc.createElement("span")
  el.className = `${prefix}-${kind}`
  el.textContent = text
  return el
}

/** The spans of a line, with the caret block on the unit under it (a blank one at the end of the line). */
export function lineParts(doc: Document, prefix: string, view: LineView): HTMLElement[] {
  if (view.kind !== "line") return [span(doc, prefix, "text", view.text)]
  return [span(doc, prefix, "text", view.before), span(doc, prefix, "caret", view.at || BLANK), span(doc, prefix, "text", view.after)]
}
