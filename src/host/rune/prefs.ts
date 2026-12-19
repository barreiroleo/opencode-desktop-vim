export interface Prefs {
  enabled: boolean
}

export const DEFAULT_PREFS: Prefs = { enabled: true }

/** A stored value that is not the expected shape falls back to the default. */
export function readPrefs(raw: unknown): Prefs {
  const enabled = typeof raw === "object" && raw !== null ? (raw as { enabled?: unknown }).enabled : undefined
  return { enabled: typeof enabled === "boolean" ? enabled : DEFAULT_PREFS.enabled }
}
