import type { Context } from "@opencode/plugin/gui"
import type { Clipboard } from "../core/ports"
import { ClipboardIpc } from "./contract"

const READ_TIMEOUT_MS = 1000

const timeout = (ms: number) =>
  new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error("clipboard read timed out")), ms))

/** Writes through the app's clipboard API and reads through the plugin's main process. A failed read rejects. */
export function createClipboard(ctx: Pick<Context, "system" | "main">): Clipboard {
  const main = ctx.main(ClipboardIpc)
  return {
    read: () => Promise.race([main.read(), timeout(READ_TIMEOUT_MS)]),
    write: (text) => ctx.system.copy(text),
  }
}
