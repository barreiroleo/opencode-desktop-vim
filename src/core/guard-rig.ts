import { createPress, createRig, type Rig } from "../testing/rig"
import type { CommandLineView, Mode } from "./ports"
import { GuardedEngine } from "./guard"

export interface GuardRig extends Omit<Rig, "engine"> {
  guard: GuardedEngine
  engine: Rig["engine"]
  /** Messages shown to the user, in order. */
  messages: string[]
  /** The notice shown after each key. */
  notices: string[]
  /** The pending keys shown after each key. */
  keys: string[]
  /** The command line shown after each key. */
  lines: Array<CommandLineView | undefined>
}

/** The real engine behind a guard, typed into an in-memory host like a browser would. */
export function createGuardRig(text = "", options: { mode?: Mode; cursor?: number } = {}): GuardRig {
  const rig = createRig(text, options)
  const messages: string[] = []
  const keys: string[] = []
  const notices: string[] = []
  const lines: Array<CommandLineView | undefined> = []
  const guard = new GuardedEngine({ inner: rig.engine, clipboard: rig.clipboard, feedback: { message: (text) => messages.push(text), keys: (text) => keys.push(text), notice: (text) => notices.push(text), oneShot: () => undefined, commandLine: (view) => lines.push(view) } })
  const passed: string[] = []
  const press = createPress(guard, rig.host, passed)
  return { ...rig, guard, messages, notices, keys, lines, passed, press }
}
