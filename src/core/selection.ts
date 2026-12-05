import type { Selection } from "./ports"

/** A native selection excludes its end unit, while Vim's visual selection includes the unit under the caret. */
export function visualEnds(text: string, { anchor, head }: Selection): Selection {
  const from = Math.min(anchor, head)
  let last = Math.max(anchor, head) - 1
  if (last > from && text[last] === "\n") last--
  return head > anchor ? { anchor: from, head: last } : { anchor: last, head: from }
}
