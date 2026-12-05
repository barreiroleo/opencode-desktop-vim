import type { Clipboard, HostCommand, HostEditor, Key, Mode, Overlay, Selection, Snapshot, Span } from "../core/ports"
import { Codec } from "../hosts/codec"

/** In-memory HostEditor: encoded text, a cursor and one undo step per replace (typing coalesces into one). */
export class FakeHost implements HostEditor {
  readonly codec = new Codec()
  readonly commands: HostCommand[] = []
  readonly replaces: Array<[number, number, string]> = []
  history: string[] = []
  private historyAt = -1
  private text: string
  private cursor = 0
  private undos: Snapshot[] = []
  private redos: Snapshot[] = []
  private typing = false

  constructor(real = "", cursor = 0) {
    this.text = this.codec.encode(real)
    this.cursor = cursor
  }

  get real() {
    return this.codec.decode(this.text)
  }

  snapshot(): Snapshot {
    return { text: this.text, cursor: this.cursor }
  }

  replace(from: number, to: number, text: string) {
    this.replaces.push([from, to, text])
    this.typing = false
    this.edit(from, to, this.codec.encode(this.codec.decode(text)))
    this.cursor = from + this.codec.encode(this.codec.decode(text)).length
  }

  /** Native typing at the cursor. Consecutive typing is one undo step. */
  type(real: string) {
    const unit = this.codec.encode(real)
    if (!this.typing) this.pushUndo()
    this.typing = true
    this.text = this.text.slice(0, this.cursor) + unit + this.text.slice(this.cursor)
    this.cursor += unit.length
  }

  /** Native line break, like Shift+Enter. */
  lineBreak() {
    this.type("\n")
  }

  /** Native Backspace. */
  backspace() {
    if (this.cursor === 0) return
    if (!this.typing) this.pushUndo()
    this.typing = true
    this.text = this.text.slice(0, this.cursor - 1) + this.text.slice(this.cursor)
    this.cursor--
  }

  setCursor(offset: number) {
    this.cursor = offset
    this.typing = false
  }

  undo() {
    return this.travel(this.undos, this.redos)
  }

  redo() {
    return this.travel(this.redos, this.undos)
  }

  dispatch(cmd: HostCommand) {
    this.commands.push(cmd)
    if (cmd !== "history.previous" && cmd !== "history.next") return
    const step = cmd === "history.previous" ? 1 : -1
    const next = this.historyAt + step
    if (next < -1 || next >= this.history.length) return
    this.historyAt = next
    this.text = this.codec.encode(next < 0 ? "" : this.history[this.history.length - 1 - next]!)
    this.cursor = this.text.length
  }

  status() {
    return { composing: false, popoverOpen: false }
  }

  /** The native selection `selection` reports. */
  selected: Selection | undefined

  selection() {
    return this.selected
  }

  /** What `visibleLines` reports. */
  visible = 10

  visibleLines() {
    return this.visible
  }

  encode(text: string) {
    return this.codec.encode(text)
  }

  decode(text: string) {
    return this.codec.decode(text)
  }

  private edit(from: number, to: number, unit: string) {
    this.pushUndo()
    this.text = this.text.slice(0, from) + unit + this.text.slice(to)
  }

  private pushUndo() {
    this.undos.push(this.snapshot())
    this.redos = []
  }

  private travel(from: Snapshot[], to: Snapshot[]) {
    const target = from.pop()
    if (!target) return false
    to.push(this.snapshot())
    this.text = target.text
    this.cursor = target.cursor
    this.typing = false
    return true
  }
}

export class FakeClipboard implements Clipboard {
  value = ""
  failRead = false
  readonly writes: string[] = []
  private gate: Promise<void> | undefined

  /** Holds reads until `release` is called, to test keys arriving mid-read. */
  hold(): () => void {
    let release!: () => void
    this.gate = new Promise((resolve) => (release = resolve))
    return release
  }

  async read() {
    await this.gate
    if (this.failRead) throw new Error("denied")
    return this.value
  }

  async write(text: string) {
    this.writes.push(text)
    this.value = text
  }
}

export class FakeOverlay implements Overlay {
  readonly calls: string[] = []
  caretAt: [Mode, number] | undefined
  highlights: Array<["visual" | "yank", number, number]> = []

  caret(mode: Mode, offset: number) {
    this.caretAt = [mode, offset]
    this.calls.push(`caret:${mode}:${offset}`)
  }

  highlight(kind: "visual" | "yank", spans: readonly Span[]) {
    for (const [from, to] of spans) {
      this.highlights.push([kind, from, to])
      this.calls.push(`highlight:${kind}:${from}:${to}`)
    }
  }

  clear() {
    this.highlights = []
    this.caretAt = undefined
    this.calls.push("clear")
  }
}

const NAMED: Record<string, string> = { Esc: "Escape", CR: "Enter", BS: "Backspace", Down: "ArrowDown", Up: "ArrowUp", Left: "ArrowLeft", Right: "ArrowRight" }

/** Splits `ciwX<Esc>` or `<C-r>` into keys. */
export function parseKeys(sequence: string): Key[] {
  return (sequence.match(/<[^>]+>|[\s\S]/gu) ?? []).map((token) => {
    const base = { ctrl: false, alt: false, meta: false, shift: false }
    if (token.startsWith("<C-")) return { ...base, key: token.slice(3, -1), ctrl: true }
    if (token.length > 1 && token.startsWith("<")) return { ...base, key: NAMED[token.slice(1, -1)] ?? token.slice(1, -1) }
    return { ...base, key: token, shift: token !== token.toLowerCase() }
  })
}

export function nativeKey(host: FakeHost, key: Key) {
  if (key.key === "Enter") host.type("\n")
  else if (key.key === "Backspace") host.backspace()
  else if ([...key.key].length === 1) host.type(key.key)
}
