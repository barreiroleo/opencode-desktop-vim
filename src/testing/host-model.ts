import type { ComposerAction, HostView, KeyResult } from "../core/key-result"
import type { Key, Snapshot } from "../core/ports"

interface Entry {
  text: string
  caret: number
}

/**
 * A plain model of the Rune composer, applying KeyResults the way the host does: the replaces of a result are
 * one undo step, undo and redo ops run outside of it, native typing coalesces into one step until something else
 * happens, and the selection and action come last. Text is real UTF-16; there are no pills.
 */
export class HostModel {
  text: string
  caret: number
  readonly actions: ComposerAction[] = []
  popoverOpen = false
  /** The fixed end of a native selection whose caret end is `caret`. Unset when the selection is collapsed. */
  anchor: number | undefined
  private undos: Entry[] = []
  private redos: Entry[] = []
  private typing = false
  /** Called whenever the text changes, as the host drops what it paints then. */
  onTextChange: (() => void) | undefined

  constructor(text = "", caret = 0) {
    this.text = text
    this.caret = caret
  }

  get real(): string {
    return this.text
  }

  /** The actions the app was asked for. */
  get commands(): readonly string[] {
    return this.actions
  }

  get depth(): number {
    return this.undos.length
  }

  snapshot(): Snapshot {
    return { text: this.text, cursor: this.caret }
  }

  view(): HostView {
    return {
      text: this.text,
      selection: { anchor: this.anchor ?? this.caret, focus: this.caret },
      pills: [],
      undoDepth: this.undos.length,
      popoverOpen: this.popoverOpen,
      composing: false,
    }
  }

  apply(result: KeyResult) {
    if (!result.consume) return
    this.typing = false
    const before = this.text
    this.applyOps(result)
    if (this.text !== before) this.onTextChange?.()
    if (result.selection) {
      this.caret = result.selection.focus
      this.anchor = result.selection.anchor === result.selection.focus ? undefined : result.selection.anchor
    }
    if (result.action) this.perform(result.action)
  }

  /** Native typing at the caret. Consecutive typing is one undo step. */
  type(real: string) {
    this.step()
    this.text = this.text.slice(0, this.caret) + real + this.text.slice(this.caret)
    this.caret += real.length
    this.onTextChange?.()
  }

  backspace() {
    if (this.caret === 0) return
    this.step()
    this.text = this.text.slice(0, this.caret - 1) + this.text.slice(this.caret)
    this.caret--
    this.onTextChange?.()
  }

  /** What the browser does with a key the plugin passed in insert mode. */
  nativeKey(key: Key) {
    if (key.key === "Enter") this.type("\n")
    else if (key.key === "Backspace") this.backspace()
    else if ([...key.key].length === 1) this.type(key.key)
  }

  private step() {
    if (!this.typing) this.push()
    this.typing = true
  }

  private push() {
    this.undos.push({ text: this.text, caret: this.caret })
    this.redos = []
  }

  private applyOps(result: KeyResult) {
    let group: Entry | undefined
    const close = () => {
      if (group && group.text !== this.text) {
        this.undos.push(group)
        this.redos = []
      }
      group = undefined
    }
    for (const op of result.ops) {
      if (op.kind !== "replace") {
        close()
        this.travel(op.kind === "undo" ? this.undos : this.redos, op.kind === "undo" ? this.redos : this.undos)
        continue
      }
      group ??= { text: this.text, caret: this.caret }
      this.text = this.text.slice(0, op.start) + op.text + this.text.slice(op.stop)
      this.caret = op.start + op.text.length
    }
    close()
  }

  private travel(from: Entry[], to: Entry[]) {
    const target = from.pop()
    if (!target) return
    to.push({ text: this.text, caret: this.caret })
    this.text = target.text
    this.caret = target.caret
  }

  private perform(action: ComposerAction) {
    this.actions.push(action)
    if (action === "newline") this.type("\n")
  }
}
