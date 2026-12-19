export interface VimConfig {
  composer: {
    /** The mode and the pending keys at the right end of the composer toolbar. */
    modeIndicator: boolean
    /** A coloured border on the composer's left edge for the mode. */
    modeBorder: boolean
  }
  /** A window-wide bar at the bottom with the mode, which also takes the command line and messages. */
  statusBar: boolean
  /** A brief "3 lines yanked" message after a yank, where the old DOM version flashed the range. */
  yankFlash: boolean
}

const DEFAULTS: VimConfig = { composer: { modeIndicator: true, modeBorder: true }, statusBar: false, yankFlash: true }

type Warn = (message: string) => void

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)

function readFlag(source: Record<string, unknown>, key: string, fallback: boolean, warn: Warn, path: string): boolean {
  const value = source[key]
  if (value === undefined) return fallback
  if (typeof value === "boolean") return value
  warn(`opencode-desktop-vim: invalid ${path}${key} ${JSON.stringify(value)}, using ${fallback}`)
  return fallback
}

function readComposer(value: unknown, warn: Warn): VimConfig["composer"] {
  if (value !== undefined && !isObject(value)) warn(`opencode-desktop-vim: invalid composer ${JSON.stringify(value)}, using the defaults`)
  const source = isObject(value) ? value : {}
  return {
    modeIndicator: readFlag(source, "modeIndicator", DEFAULTS.composer.modeIndicator, warn, "composer."),
    modeBorder: readFlag(source, "modeBorder", DEFAULTS.composer.modeBorder, warn, "composer."),
  }
}

/** Reads the plugin options of `opencode.json`: the `vim` object when there is one, else the options themselves. */
export function readConfig(options: unknown, warn: Warn = console.warn): VimConfig {
  const root = isObject(options) ? options : {}
  const source = isObject(root.vim) ? root.vim : root
  return {
    composer: readComposer(source.composer, warn),
    statusBar: readFlag(source, "statusBar", DEFAULTS.statusBar, warn, ""),
    yankFlash: readFlag(source, "yankFlash", DEFAULTS.yankFlash, warn, ""),
  }
}
