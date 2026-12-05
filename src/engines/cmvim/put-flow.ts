import type { CmSession } from "./session"
import { cleanClipboardText } from "../../core/clipboard-text"
import { PutGate } from "../../core/put-gate"
import type { Clipboard, HostEditor, Key, Snapshot } from "../../core/ports"

interface Queued {
  key: Key
  host: HostEditor
}

/** What the put flow needs from the engine. */
export interface PutTarget {
  /** The clipboard holds text the engine did not write. It becomes the unnamed register. */
  useClipboard(encoded: string, linewise: boolean): void
  /** Runs the command key of the put. */
  run(name: string, host: HostEditor): void
  handle(key: Key, host: HostEditor): { consumed: boolean }
  isInsert(): boolean
  /** The last text the engine sent to the clipboard. */
  lastWritten(): string
}

/** Applies a typed key by hand, for a queued key that turned out to be plain insert-mode typing. */
function typeKey(key: Key, host: HostEditor) {
  const { cursor } = host.snapshot()
  const unit = key.key === "Enter" ? "\n" : [...key.key].length === 1 ? key.key : ""
  if (unit) host.replace(cursor, cursor, unit)
}

/** `p` reads the clipboard asynchronously. Keys typed meanwhile wait, then replay in order. */
export class PutFlow {
  private readonly gate = new PutGate<Queued>()

  constructor(
    private readonly clipboard: Clipboard,
    private readonly target: PutTarget,
  ) {}

  get reading() {
    return this.gate.reading
  }

  enqueue(key: Key, host: HostEditor) {
    this.gate.enqueue({ key, host })
  }

  cancel() {
    this.gate.cancel()
  }

  /** Reads the clipboard, then runs the put. It is cancelled if the prompt changed meanwhile. */
  start(name: string, host: HostEditor, snap: Snapshot): { consumed: boolean } {
    const epoch = this.gate.begin()
    this.clipboard
      .read()
      .catch(() => "")
      .then((text) => this.finish(epoch, name, host, snap, cleanClipboardText(text ?? "")))
    return { consumed: true }
  }

  private finish(epoch: number, name: string, host: HostEditor, snap: Snapshot, text: string) {
    if (!this.gate.finish(epoch)) return
    const now = host.snapshot()
    if (now.text !== snap.text || now.cursor !== snap.cursor) return this.gate.dropQueued()
    // An empty, unreadable or unchanged clipboard keeps the core's own register.
    if (text && text !== this.target.lastWritten()) this.target.useClipboard(host.encode(text), text.endsWith("\n"))
    this.target.run(name, host)
    this.drain()
  }

  private drain() {
    for (let item = this.gate.next(); item; item = this.gate.next()) {
      const result = this.target.handle(item.key, item.host)
      if (!result.consumed && this.target.isInsert()) typeKey(item.key, item.host)
    }
  }
}

/** `p`, `P` and `.` repeating a put read the clipboard first. A register or operator in front means a different command. */
export function isPut(session: CmSession, name: string): boolean {
  const { vim } = session
  if (vim.insertMode || vim.inputState.registerName || vim.inputState.operator) return false
  if (name === "p" || name === "P") return true
  return name === "." && (vim.lastEditActionCommand as { action?: string } | undefined)?.action === "paste"
}
