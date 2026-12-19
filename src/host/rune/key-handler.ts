import type { KeyResult } from "../../core/key-result"
import type { HostView } from "../../core/key-result"
import type { Key } from "../../core/ports"
import { readView, type ComposerReads } from "./host-view"
import { toKey, type RuneKeyEvent } from "./key-bridge"
import { toRuneResult, type RuneKeyResult } from "./result"

export interface KeyHandlerDeps {
  composer: ComposerReads
  enabled: () => boolean
  onKey: (key: Key, view: HostView) => KeyResult
  log: (message: string) => void
}

/**
 * The function the host calls for every composer key. It never throws: any error lets the key through and is
 * logged once, so a bug in the plugin cannot make the composer unusable or flood the console.
 */
export function createKeyHandler(deps: KeyHandlerDeps): (event: RuneKeyEvent) => RuneKeyResult | false {
  let reported = false
  return (event) => {
    if (!deps.enabled()) return false
    try {
      const key = toKey(event)
      return toRuneResult(deps.onKey(key, readView(deps.composer, event)), key)
    } catch (error) {
      if (!reported) deps.log(`opencode-desktop-vim: key handler failed, passing keys through: ${String(error)}`)
      reported = true
      return false
    }
  }
}
