import type { Vim } from "@replit/codemirror-vim-core"
import type { Key } from "../../core/ports"

/** Ctrl-J and Ctrl-N are `j`, Ctrl-P is `k`, outside insert mode. */
const CTRL_MOTIONS: Record<string, string> = { j: "j", n: "j", p: "k" }

/**
 * The key name the core uses (`a`, `<Esc>`, `<C-a>`), or undefined for keys it never sees: Alt and Meta chords
 * and bare modifiers. Ctrl-[ is Esc.
 */
export function vimName(Vim: Vim, key: Key, insertMode: boolean): string | undefined {
  if (key.alt || key.meta) return undefined
  if (key.ctrl && key.key === "[") return "<Esc>"
  const motion = key.ctrl && !insertMode ? CTRL_MOTIONS[key.key] : undefined
  if (motion) return motion
  return Vim.vimKeyFromEvent({ key: key.key, ctrlKey: key.ctrl, altKey: false, metaKey: false, shiftKey: key.shift } as Parameters<Vim["vimKeyFromEvent"]>[0])
}

/** Alt+character types nothing in normal mode, so the engine consumes it. In insert mode the app gets it. */
export function swallowsAlt(key: Key, insertMode: boolean): boolean {
  return key.alt && !key.ctrl && !key.meta && [...key.key].length === 1 && !insertMode
}
