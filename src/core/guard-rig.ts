import { nativeKey, parseKeys } from "../testing/fakes"
import { createRig, type EngineId, type Rig } from "../testing/rig"
import type { CommandLineView, Mode } from "./ports"
import { GuardedEngine } from "./guard"

export interface GuardRig extends Omit<Rig, "engine"> {
  guard: GuardedEngine
  engine: Rig["engine"]
  /** Messages shown to the user, in order. */
  messages: string[]
  /** The pending keys shown after each key. */
  keys: string[]
  /** The command line shown after each key. */
  lines: Array<CommandLineView | undefined>
}

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve()
}

/** A real engine (Vimee unless told otherwise) behind a guard, typed into an in-memory host like a browser would. */
export function createGuardRig(text = "", options: { mode?: Mode; cursor?: number; engine?: EngineId } = {}): GuardRig {
  const rig = createRig(text, options)
  const messages: string[] = []
  const keys: string[] = []
  const lines: Array<CommandLineView | undefined> = []
  const guard = new GuardedEngine({ inner: rig.engine, clipboard: rig.clipboard, feedback: { message: (text) => messages.push(text), keys: (text) => keys.push(text), oneShot: () => undefined, commandLine: (view) => lines.push(view) } })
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
  return { ...rig, guard, messages, keys, lines, passed, press }
}
