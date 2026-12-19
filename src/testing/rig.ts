import type { Mode, VimEngine } from "../core/ports"
import { CmVimEngine } from "../engines/cmvim/engine"
import { FakeClipboard, FakeHost, FakeOverlay, nativeKey, parseKeys } from "./fakes"

export interface Rig<Host = FakeHost> {
  engine: VimEngine
  host: Host
  clipboard: FakeClipboard
  overlay: FakeOverlay
  /** Keys the engine did not consume in normal mode (they would reach the app). */
  passed: string[]
  /** Types keys like a browser: unconsumed keys in insert mode go into the host. */
  press(sequence: string): Promise<void>
}

/** What the rigs give an engine factory. */
export interface EngineDeps {
  clipboard: FakeClipboard
  overlay: FakeOverlay
  defaultMode: Mode
  onMessage?: (message: string) => void
  onYank?: (note: string) => void
}

export type EngineFactory = (deps: EngineDeps) => VimEngine

export const cmvimFactory: EngineFactory = (deps) => new CmVimEngine({ ...deps, schedule: () => () => {} })

export interface RigOptions {
  /** The engine under test. Defaults to the Vim core. */
  engine?: EngineFactory
  mode?: Mode
  cursor?: number
  /** Messages the engine shows in its status line. */
  onMessage?: (message: string) => void
  /** The brief note a yank leaves. */
  onYank?: (note: string) => void
}

export const flush = async (ticks = 5) => {
  for (let i = 0; i < ticks; i++) await Promise.resolve()
}

/** Types keys into `engine` like a browser: unconsumed keys in insert mode go into the host, in normal mode into `passed`. */
export function createPress(engine: VimEngine, host: FakeHost, passed: string[]): Rig["press"] {
  return async (sequence) => {
    for (const key of parseKeys(sequence)) {
      const insert = engine.mode() === "insert"
      const { consumed } = engine.handleKey(key, host)
      if (!consumed && insert) nativeKey(host, key)
      else if (!consumed) passed.push(key.key)
      await flush()
    }
  }
}

/** An engine over an in-memory host, typed into like a browser would. */
export function createRig(text = "", options: RigOptions = {}): Rig {
  const host = new FakeHost(text, options.cursor ?? 0)
  const clipboard = new FakeClipboard()
  const overlay = new FakeOverlay()
  const engine = (options.engine ?? cmvimFactory)({ clipboard, overlay, defaultMode: options.mode ?? "normal", onMessage: options.onMessage, onYank: options.onYank })
  engine.focus(host)
  const passed: string[] = []
  const press = createPress(engine, host, passed)
  return { engine, host, clipboard, overlay, passed, press }
}
