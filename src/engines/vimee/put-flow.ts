import { PutGate } from "../../core/put-gate"
import type { Clipboard, HostEditor, Snapshot } from "../../core/ports"
import type { VimKey } from "./keys"
import { typeKey } from "./native-typing"
import { cleanClipboardText } from "./registers"

export interface QueuedKey {
  key: VimKey
  host: HostEditor
}

/** What the put flow needs from the engine. */
export interface PutTarget {
  setRegister(encodedText: string): void
  execute(key: VimKey, host: HostEditor, snap: Snapshot): void
  handle(key: VimKey, host: HostEditor): { consumed: boolean }
  isInsert(): boolean
}

/** `p` reads the clipboard asynchronously. Keys typed meanwhile wait, then replay in order. */
export class PutFlow {
  private readonly gate = new PutGate<QueuedKey>()

  constructor(
    private readonly clipboard: Clipboard,
    private readonly target: PutTarget,
  ) {}

  get reading() {
    return this.gate.reading
  }

  enqueue(key: VimKey, host: HostEditor) {
    this.gate.enqueue({ key, host })
  }

  cancel() {
    this.gate.cancel()
  }

  /** Reads the clipboard, then runs the put. It is cancelled if the prompt changed meanwhile. */
  start(key: VimKey, host: HostEditor, snap: Snapshot): { consumed: boolean } {
    const epoch = this.gate.begin()
    this.clipboard
      .read()
      .catch(() => "")
      .then((text) => this.finish(epoch, key, host, snap, cleanClipboardText(text ?? "")))
    return { consumed: true }
  }

  private finish(epoch: number, key: VimKey, host: HostEditor, snap: Snapshot, text: string) {
    if (!this.gate.finish(epoch)) return
    const now = host.snapshot()
    if (now.text !== snap.text || now.cursor !== snap.cursor) return this.gate.dropQueued()
    // An empty or unreadable clipboard keeps vimee's own register: the last yanked text.
    if (text) this.target.setRegister(host.encode(text))
    this.target.execute(key, host, snap)
    this.drain()
  }

  private drain() {
    for (let item = this.gate.next(); item; item = this.gate.next()) {
      const result = this.target.handle(item.key, item.host)
      if (!result.consumed && this.target.isInsert()) typeKey(item.key, item.host)
    }
  }
}
