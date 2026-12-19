import type { Clipboard } from "../../core/ports"

/** The two clipboard calls of the host's System service. Reading needs the `clipboard-read` capability. */
export interface ClipboardService {
  CopyText(text: string): void
  ClipboardTextAsync(): Promise<string | null | undefined>
}

export function createClipboard(system: ClipboardService): Clipboard {
  return {
    read: async () => (await system.ClipboardTextAsync()) ?? "",
    write: async (text) => system.CopyText(text),
  }
}
