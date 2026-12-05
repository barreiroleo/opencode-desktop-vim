import type { Mode, Overlay, Span } from "../../core/ports"
import type { CmSession } from "./session"

/** The selected spans of a visual mode. A block has one span per line. */
function selectionSpans(session: CmSession, mode: Mode): Span[] {
  const { cm } = session
  const text = cm.text
  const spans = cm.ranges
    .map((r) => [cm.indexFromPos(r.anchor), cm.indexFromPos(r.head)].sort((a, b) => a - b) as [number, number])
    .filter(([from, to]) => to > from)
  if (mode !== "visual-line") return spans
  // A linewise selection takes the line break at its end.
  return spans.map(([from, to]): Span => [from, text[to] === "\n" ? to + 1 : to])
}

/** Redraws everything the overlay shows. The host selection stays collapsed, so selection is an overlay only. */
export function drawOverlay(overlay: Overlay, session: CmSession) {
  const mode = session.mode()
  overlay.clear()
  const spans = mode.startsWith("visual") ? selectionSpans(session, mode) : []
  if (spans.length) overlay.highlight("visual", spans)
  overlay.caret(mode, session.hostCursor(session.cm.text))
}
