import type { Mode } from "./core/ports"

export interface VimConfig {
  defaultMode: Extract<Mode, "insert" | "normal">
  modeIndicator: "full" | "none"
  /** The Vim implementation: the default Vimee, or the CodeMirror vim core (more commands, still experimental). */
  engine: "vimee" | "cmvim"
}

const DEFAULTS: VimConfig = { defaultMode: "insert", modeIndicator: "full", engine: "vimee" }
const CHOICES = {
  defaultMode: ["insert", "normal"],
  modeIndicator: ["full", "none"],
  engine: ["vimee", "cmvim"],
} as const

type Warn = (message: string) => void

function readChoice<K extends keyof VimConfig>(source: Record<string, unknown>, key: K, warn: Warn): VimConfig[K] {
  const value = source[key]
  if (value === undefined) return DEFAULTS[key]
  if ((CHOICES[key] as readonly unknown[]).includes(value)) return value as VimConfig[K]
  warn(`opencode-desktop-vim: invalid ${key} ${JSON.stringify(value)}, using "${DEFAULTS[key]}"`)
  return DEFAULTS[key]
}

/** Reads the plugin options of `opencode.json`: the `vim` object when there is one, else the options themselves. */
export function readConfig(options: unknown, warn: Warn = console.warn): VimConfig {
  const root = typeof options === "object" && options !== null ? (options as Record<string, unknown>) : {}
  const nested = root.vim
  const source = typeof nested === "object" && nested !== null ? (nested as Record<string, unknown>) : root
  return {
    defaultMode: readChoice(source, "defaultMode", warn),
    modeIndicator: readChoice(source, "modeIndicator", warn),
    engine: readChoice(source, "engine", warn),
  }
}
