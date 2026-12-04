import type { CursorPosition, VimContext } from "@vimee/core"
import type { Mode, Overlay } from "../../core/ports"
import { clamp, lineSpan, offsetOf } from "./buffer"
import type { Step, YankAction } from "./process-key"

export type Span = [from: number, to: number]

export interface View {
  mode: Mode
  text: string
  cursor: CursorPosition
  anchor: CursorPosition | null
  yank?: Span
}

/** The selected units [from, to) of a visual mode, including the unit under the cursor. */
export function selectionSpan(mode: Mode, text: string, cursor: CursorPosition, anchor: CursorPosition | null) {
  if (!anchor || (mode !== "visual" && mode !== "visual-line")) return undefined
  if (mode === "visual-line") {
    const [from, to] = lineSpan(text, Math.min(anchor.line, cursor.line), Math.max(anchor.line, cursor.line))
    return [from, Math.min(text.length, to + 1)] as Span
  }
  const a = offsetOf(text, anchor)
  const b = offsetOf(text, cursor)
  return [Math.min(a, b), Math.min(text.length, Math.max(a, b) + 1)] as Span
}

/** What a yank flashes: the whole lines of a linewise yank, or the yanked units from the cursor. */
export function yankSpan(text: string, cursor: CursorPosition, yanked: string): Span | undefined {
  if (!yanked) return undefined
  if (yanked.endsWith("\n")) {
    const lines = yanked.split("\n").length - 1
    const [from, to] = lineSpan(text, cursor.line, cursor.line + lines - 1)
    return [from, Math.min(text.length, to + 1)]
  }
  const from = offsetOf(text, cursor)
  return [from, clamp(from + yanked.length, from, text.length)]
}

/** The span a yank flashes: the selection for a visual `y`, else the yanked text at the new cursor. */
export function flashSpan(before: VimContext, key: string, step: Step, ctx: VimContext, oldText: string, text: string) {
  const yanked = step.actions.find((action): action is YankAction => action.type === "yank")
  const visualYank = (before.mode === "visual" || before.mode === "visual-line") && key === "y"
  if (!yanked || (before.operator !== "y" && !visualYank)) return undefined
  if (visualYank) return selectionSpan(before.mode as Mode, oldText, before.cursor, before.visualAnchor)
  return yankSpan(text, ctx.cursor, yanked.text)
}

/** Redraws everything the overlay shows. The host selection stays collapsed, so selection is an overlay only. */
export function render(overlay: Overlay, view: View) {
  overlay.clear()
  if (view.yank && view.mode === "normal") overlay.highlight("yank", view.yank[0], view.yank[1])
  const selection = selectionSpan(view.mode, view.text, view.cursor, view.anchor)
  if (selection) overlay.highlight("visual", selection[0], selection[1])
  overlay.caret(view.mode, offsetOf(view.text, view.cursor))
}
