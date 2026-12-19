import { collapseChange } from "../../core/undo-group"
import { typedKeys } from "../../core/typed-keys"
import type { HostEditor, Key, Snapshot } from "../../core/ports"
import { Pos } from "./pos"
import { copyRanges, type CmSession } from "./session"
import type { Range } from "./shim"

/** Where an insert started. The typing is replayed into the shim from this baseline at Esc. */
interface Entry {
  text: string
  ranges: Range[]
  /** Text before the command that entered insert mode, when that command changed it. */
  origin?: string
}

/**
 * Insert-mode typing is native, so the core never saw it. This records where an insert began and, at Esc, replays
 * what was typed into the shim, so `.`, counts like `3ix` and the `.` register see it. Replace mode (`R`) is typed by hand.
 */
export class InsertTyping {
  private entry: Entry | undefined
  private overwritten: string[] = []

  /** The insert started before any key, or the editor was focused in insert mode. */
  begin(session: CmSession, text: string) {
    this.entry = { text, ranges: copyRanges(session.cm.ranges) }
  }

  /** Keeps the entry while insert mode lasts. A command that entered it with an edit leaves the text before it as the origin. */
  track(session: CmSession, origin: string | undefined) {
    if (!session.vim.insertMode) this.entry = undefined
    else this.entry ??= { text: session.cm.text, ranges: copyRanges(session.cm.ranges), origin }
  }

  clear() {
    this.entry = undefined
    this.overwritten = []
  }

  /** Replace mode: a printable key overwrites the character under the caret. Everything else is native. */
  overwrite(session: CmSession, key: Key, host: HostEditor): { consumed: boolean } {
    if (!session.cm.state.overwrite || key.ctrl || [...key.key].length !== 1) return { consumed: false }
    const { text, cursor } = host.snapshot()
    const replaces = cursor < text.length && text[cursor] !== "\n"
    host.replace(cursor, replaces ? cursor + 1 : cursor, key.key)
    host.setCursor(cursor + 1)
    this.overwritten.push(key.key)
    return { consumed: true }
  }

  /** Esc: replays the typing into the shim, lets the core leave insert mode, and makes the change one undo step. */
  leave(session: CmSession, host: HostEditor, finish?: (entryText: string) => boolean) {
    const snap = host.snapshot()
    const entry = this.entry
    if (entry) this.replay(session, entry, snap)
    session.baseline = snap.text
    session.key("<Esc>")
    const { edit } = session.applyTo(host)
    const repeated = !!entry && !!finish?.(entry.text)
    const origin = entry && (entry.origin ?? (edit || repeated || this.overwritten.length ? entry.text : undefined))
    this.clear()
    if (origin !== undefined && origin !== session.baseline) collapseChange(host, origin)
    session.lastCursor = host.snapshot().cursor
  }

  private replay(session: CmSession, entry: Entry, snap: Snapshot) {
    const cm = session.cm
    cm.load(entry.text)
    cm.ranges = copyRanges(entry.ranges)
    cm.primary = 0
    if (cm.state.overwrite && this.overwritten.length) this.replayOverwrite(session)
    else this.replayTyping(session, entry, snap)
    // With several carets the shim holds the result of all of them, so the host text is not the one to take.
    if (cm.ranges.length > 1) return
    if (cm.text !== snap.text) cm.load(snap.text)
    cm.setCursor(cm.posFromIndex(snap.cursor))
  }

  private replayTyping(session: CmSession, entry: Entry, snap: Snapshot) {
    const start = session.cm.indexFromPos(entry.ranges[0]!.head)
    let chunk = ""
    const flush = () => {
      if (chunk) this.insertAtCarets(session, chunk)
      chunk = ""
    }
    session.cm.operation(() => {
      for (const key of typedKeys(entry.text, snap.text, start)) {
        if (key === "Backspace" || key === "Delete") {
          flush()
          this.deleteAtCarets(session, key)
        } else chunk += key === "Enter" ? "\n" : key === "Tab" ? "\t" : key
      }
      flush()
    })
  }

  private replayOverwrite(session: CmSession) {
    const cm = session.cm
    cm.operation(() => {
      for (const ch of this.overwritten) {
        const head = cm.getCursor()
        const over = head.ch < cm.getLine(head.line).length
        cm.replaceRange(ch, head, over ? new Pos(head.line, head.ch + 1) : head, "+input")
      }
    })
  }

  private insertAtCarets(session: CmSession, text: string) {
    const cm = session.cm
    for (let i = 0; i < cm.ranges.length; i++) {
      const head = cm.ranges[i]!.head
      cm.replaceRange(text, head, head, "+input")
    }
  }

  /** The core watches Backspace and Delete in insert mode, so it gets the key event too. */
  private deleteAtCarets(session: CmSession, which: "Backspace" | "Delete") {
    const cm = session.cm
    cm.input.dispatchEvent({ type: "keydown", key: which, defaultPrevented: false, preventDefault() {}, stopPropagation() {} })
    for (let i = 0; i < cm.ranges.length; i++) {
      const at = cm.indexFromPos(cm.ranges[i]!.head)
      const [from, to] = which === "Backspace" ? [at - 1, at] : [at, at + 1]
      if (from >= 0 && to <= cm.text.length) cm.replaceRange("", cm.posFromIndex(from), cm.posFromIndex(to), "+delete")
    }
  }
}
