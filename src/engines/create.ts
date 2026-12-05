import type { Clipboard, Mode, Overlay, VimEngine } from "../core/ports"
import { CmVimEngine } from "./cmvim/engine"
import { VimeeEngine } from "./vimee/engine"

export type EngineId = "vimee" | "cmvim"

export interface EngineDeps {
  clipboard: Clipboard
  overlay: Overlay
  defaultMode: Mode
  /** Messages the engine itself reports. Only the cmvim engine has any. */
  onMessage?: (message: string) => void
}

/** The engine the `vim.engine` option names. */
export function createEngine(id: EngineId, deps: EngineDeps): VimEngine {
  if (id === "cmvim") return new CmVimEngine(deps)
  return new VimeeEngine({ clipboard: deps.clipboard, overlay: deps.overlay, defaultMode: deps.defaultMode })
}
