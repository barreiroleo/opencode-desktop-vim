import type { ComposerDecorations, HostView, KeyResult } from "../../core/key-result"
import type { Key } from "../../core/ports"
import { readView, type ComposerReads } from "./host-view"
import { toKey, type RuneKeyEvent } from "./key-bridge"
import { toRuneResult, type RuneKeyResult } from "./result"
import type { DeferredComposer } from "./deferred"

export interface KeyHandlerDeps {
  composer: ComposerReads & DeferredComposer & {
    SetSelection(anchor: number, focus: number): boolean
    RevealCaret(): void
    SetDecorations?(decor: ComposerDecorations): void
  }
  enabled: () => boolean
  onKey: (key: Key, view: HostView) => KeyResult
  log: (message: string) => void
}

/**
 * The function the host calls for every composer key. It never throws: any error lets the key through and is
 * logged once, so a bug in the plugin cannot make the composer unusable or flood the console.
 */
export function createKeyHandler(deps: KeyHandlerDeps): (event: RuneKeyEvent) => Pick<RuneKeyResult, "consume" | "action"> | false {
  let reported = false
  return (event) => {
    if (!deps.enabled()) return false
    try {
      const key = toKey(event)
      const c = deps.composer
      const result = toRuneResult(deps.onKey(key, readView(c, event)), key)
      if (!result || !event.bufferedWrites) return result
      if (result.ops.length) {
        if (!c.ReplaceRanges(result.ops, result.selection)) return false
      } else if (result.selection) {
        c.SetSelection(result.selection.anchor, result.selection.focus)
      }
      if (result.reveal) c.RevealCaret()
      if (result.decor) c.SetDecorations?.(result.decor)
      return result.action ? { consume: true, action: result.action } : { consume: true }
    } catch (error) {
      if (!reported) deps.log(`opencode-desktop-vim: key handler failed, passing keys through: ${String(error)}`)
      reported = true
      return false
    }
  }
}
