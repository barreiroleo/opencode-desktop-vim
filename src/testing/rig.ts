import type { Mode, VimEngine } from "../core/ports"
import { CmVimEngine } from "../engines/cmvim/engine"
import type { EngineId } from "../engines/create"
import { VimeeEngine } from "../engines/vimee/engine"
import { FakeClipboard, FakeHost, FakeOverlay, nativeKey, parseKeys } from "./fakes"

export type { EngineId }

export interface Rig {
  engine: VimEngine
  host: FakeHost
  clipboard: FakeClipboard
  overlay: FakeOverlay
  /** Keys the engine did not consume in normal mode (they would reach the app). */
  passed: string[]
  /** Types keys like a browser: unconsumed keys in insert mode go into the host. */
  press(sequence: string): Promise<void>
}

export interface RigOptions {
  mode?: Mode
  cursor?: number
  engine?: EngineId
  /** Messages an engine shows in its status line. Only cmvim has any. */
  onMessage?: (message: string) => void
}

interface Fakes {
  clipboard: FakeClipboard
  overlay: FakeOverlay
  defaultMode: Mode
  onMessage?: (message: string) => void
}

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve()
}

function createVimee({ clipboard, overlay, defaultMode }: Fakes): VimEngine {
  const timers: Array<() => void> = []
  return new VimeeEngine({
    clipboard,
    overlay,
    defaultMode,
    schedule: (fn) => {
      timers.push(fn)
      return () => timers.splice(timers.indexOf(fn), 1)
    },
  })
}

const ENGINES: Record<EngineId, (fakes: Fakes) => VimEngine> = {
  vimee: createVimee,
  cmvim: ({ clipboard, overlay, defaultMode, onMessage }) =>
    new CmVimEngine({ clipboard, overlay, defaultMode, onMessage, schedule: () => () => {} }),
}

/** An engine over an in-memory host, typed into like a browser would. */
export function createRig(text = "", options: RigOptions = {}): Rig {
  const host = new FakeHost(text, options.cursor ?? 0)
  const clipboard = new FakeClipboard()
  const overlay = new FakeOverlay()
  const engine = ENGINES[options.engine ?? "vimee"]({ clipboard, overlay, defaultMode: options.mode ?? "normal", onMessage: options.onMessage })
  const passed: string[] = []
  const press = async (sequence: string) => {
    for (const key of parseKeys(sequence)) {
      const insert = engine.mode() === "insert"
      const { consumed } = engine.handleKey(key, host)
      if (!consumed && insert) nativeKey(host, key)
      else if (!consumed) passed.push(key.key)
      await flush()
    }
  }
  return { engine, host, clipboard, overlay, passed, press }
}
