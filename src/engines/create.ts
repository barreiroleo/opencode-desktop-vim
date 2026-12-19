import type { Clipboard, Mode, Overlay, VimEngine } from "../core/ports"
import { CmVimEngine } from "./cmvim/engine"

export interface EngineDeps {
  clipboard: Clipboard
  overlay: Overlay
  defaultMode: Mode
  onMessage?: (message: string) => void
  onYank?: (note: string) => void
}

export function createEngine(deps: EngineDeps): VimEngine {
  return new CmVimEngine(deps)
}
