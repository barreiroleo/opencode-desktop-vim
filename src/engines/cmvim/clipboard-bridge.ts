import type { Vim } from "@replit/codemirror-vim-core"
import type { Clipboard, HostEditor } from "../../core/ports"

/** Mirrors what the core yanks and deletes to the system clipboard, so `p` can read what other apps copied. */
export class ClipboardBridge {
  private writes: string[] = []
  private lastWritten = ""

  constructor(private readonly clipboard: Clipboard) {}

  /** The last text sent to the clipboard. A read that returns it holds nothing new. */
  get last(): string {
    return this.lastWritten
  }

  /** Unnamed-register yanks and deletes are queued for the clipboard. Named registers stay in the editor. */
  hook(Vim: Vim) {
    const controller = Vim.getRegisterController()
    const push = controller.pushText.bind(controller)
    controller.pushText = (name, operator, text, linewise, blockwise) => {
      push(name, operator, text, linewise, blockwise)
      if (!name && text && operator !== "search") this.writes.push(text)
    }
  }

  /** Sends the queued texts, decoded to real text. */
  flush(host: HostEditor) {
    for (const text of this.writes.splice(0)) {
      const real = host.decode(text).replaceAll("\0", "")
      this.lastWritten = real
      this.clipboard.write(real).catch(() => undefined)
    }
  }

  reset() {
    this.writes = []
    this.lastWritten = ""
  }
}
