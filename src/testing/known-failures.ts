import type { EngineId } from "./rig"

/** Contract and parity tests (by name) an engine does not pass yet. They run as `it.fails`. */
export const KNOWN_FAILURES: Record<EngineId, ReadonlySet<string>> = {
  vimee: new Set(),
  cmvim: new Set(),
}
