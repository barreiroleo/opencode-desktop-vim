import { cleanClipboardText } from "./clipboard-text"
import {
  dedentLine,
  deleteBack,
  deleteToLineStart,
  deleteWordBack,
  indentLine,
  type Edit,
} from "./line-edit"
import type { Clipboard, HostEditor, Key } from "./ports"

export interface InsertChordDeps {
  clipboard: Clipboard
  /** A named register of the engine, as snapshot text. */
  register?: (name: string) => string | undefined
  notify: (message: string) => void
}

/** Registers that hold what was last yanked or deleted, which the system clipboard mirrors. */
const CLIPBOARD_REGISTERS = new Set(['"', "0", "+", "*"])

/** Ctrl chords that edit text in insert mode. Ctrl-A would select all, and has no Vim meaning here, so it does nothing. */
export const INSERT_CHORDS = new Set(["w", "u", "h", "t", "d", "a", "r"])

const applyEdit = (host: HostEditor, edit: (Edit & { cursor?: number }) | undefined) => {
  if (!edit) return
  host.replace(edit.from, edit.to, edit.text)
  if (edit.cursor !== undefined) host.setCursor(edit.cursor)
}

/** Insert-mode chords of Vim, done through the host so they stay one native undo step each. */
export class InsertChords {
  private awaitingRegister = false

  constructor(private readonly deps: InsertChordDeps) {}

  /** Ctrl-R was typed and its register name has not been. */
  get waiting(): boolean {
    return this.awaitingRegister
  }

  cancel() {
    this.awaitingRegister = false
  }

  /** Handles a key typed in insert mode. Returns whether it was a chord of its own. */
  handle(key: Key, host: HostEditor): boolean {
    if (this.awaitingRegister) {
      this.awaitingRegister = false
      if (key.key !== "Escape" && !key.ctrl && [...key.key].length === 1) this.insertRegister(key.key, host)
      return true
    }
    if (!key.ctrl || key.alt || key.meta || key.shift || !INSERT_CHORDS.has(key.key.toLowerCase())) return false
    this.run(key.key.toLowerCase(), host)
    return true
  }

  private run(name: string, host: HostEditor) {
    const { text, cursor } = host.snapshot()
    if (name === "w") applyEdit(host, deleteWordBack(text, cursor))
    else if (name === "u") applyEdit(host, deleteToLineStart(text, cursor))
    else if (name === "h") applyEdit(host, deleteBack(cursor))
    else if (name === "t") applyEdit(host, indentLine(text, cursor))
    else if (name === "d") applyEdit(host, dedentLine(text, cursor))
    else if (name === "r") this.awaitingRegister = true
  }

  private insertRegister(name: string, host: HostEditor) {
    if (CLIPBOARD_REGISTERS.has(name)) return void this.insertClipboard(host)
    const text = this.deps.register?.(name.toLowerCase())
    if (text) this.insertAtCursor(host, text)
    else this.deps.notify(`Nothing in register ${name}`)
  }

  private insertAtCursor(host: HostEditor, text: string) {
    const { cursor } = host.snapshot()
    host.replace(cursor, cursor, text)
  }

  private async insertClipboard(host: HostEditor) {
    const text = cleanClipboardText(await this.deps.clipboard.read().catch(() => ""))
    if (text) this.insertAtCursor(host, host.encode(text))
  }
}
