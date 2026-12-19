import { HistoryRecall } from "../../core/history-recall"
import type { HostEditor, Key, Snapshot } from "../../core/ports"

type Result = { consumed: boolean }

/** The keys of an idle normal mode the host owns instead of the core: Esc, Enter (submit), j and k (prompt history) and U. */
export class HostKeys {
  private readonly recall = new HistoryRecall()

  constructor(private readonly say: (message: string) => void) {}

  clear() {
    this.recall.clear()
  }

  /** The key's result, or undefined when the core runs it. */
  handle(name: string, key: Key, host: HostEditor, snap: Snapshot): Result | undefined {
    if (name === "<Esc>") return { consumed: false }
    if (name === "<CR>") return this.submit(host)
    if (name === "U") return this.lineUndo()
    if (!key.ctrl && (name === "j" || name === "k") && this.recall.canBrowse(snap.text)) return this.browse(name, host, snap.text)
    return undefined
  }

  /** Line undo (`U`) would need the history of the line, which the host's native undo does not keep. */
  private lineUndo(): Result {
    this.say("Not supported: U")
    return { consumed: true }
  }

  /** Sends the prompt, from Enter, `ZZ` or `:w`. */
  submit(host: HostEditor | undefined): Result {
    this.recall.clear()
    host?.dispatch("submit")
    return { consumed: true }
  }

  private browse(name: "j" | "k", host: HostEditor, text: string): Result {
    host.setCursor(name === "k" ? 0 : text.length)
    host.dispatch(name === "k" ? "history.previous" : "history.next")
    this.recall.browsed(host.snapshot().text)
    return { consumed: true }
  }
}
