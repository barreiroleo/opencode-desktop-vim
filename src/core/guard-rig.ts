import { createRig, nativeKey, parseKeys, type Rig } from "../engines/vimee/test-support"
import type { Mode } from "./ports"
import { GuardedEngine } from "./guard"

export interface GuardRig extends Omit<Rig, "engine"> {
  guard: GuardedEngine
  engine: Rig["engine"]
  /** Messages shown to the user, in order. */
  messages: string[]
}

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve()
}

/** The real Vimee engine behind a guard, typed into an in-memory host like a browser would. */
export function createGuardRig(text = "", options: { mode?: Mode; cursor?: number } = {}): GuardRig {
  const rig = createRig(text, options)
  const messages: string[] = []
  const guard = new GuardedEngine({ inner: rig.engine, clipboard: rig.clipboard, notify: (message) => messages.push(message) })
  const passed: string[] = []
  const press = async (sequence: string) => {
    for (const key of parseKeys(sequence)) {
      const insert = guard.mode() === "insert"
      const { consumed } = guard.handleKey(key, rig.host)
      if (!consumed && insert) nativeKey(rig.host, key)
      else if (!consumed) passed.push(key.key)
      await flush()
    }
  }
  return { ...rig, guard, messages, passed, press }
}
