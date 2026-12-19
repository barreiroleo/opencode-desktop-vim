import { LineInput } from "../../core/line-input"
import type { CommandLineView, Key } from "../../core/ports"

/** The fields of a DOM key event the core reads in its prompt handlers. */
function keyEvent(name: string, key: Key, target: object) {
  return {
    key: name,
    ctrlKey: key.ctrl,
    altKey: false,
    metaKey: false,
    shiftKey: key.shift,
    target,
    defaultPrevented: false,
    preventDefault() {},
    stopPropagation() {},
  }
}

interface DialogOptions {
  onKeyDown?: Function
  onKeyUp?: Function
  value?: string
}

const isCancel = (key: Key) => key.key === "Escape" || (key.ctrl && (key.key === "c" || key.key === "["))

/** Up and Down, or Ctrl-P and Ctrl-N, recall the history the core keeps per prompt kind. */
function historyName(key: Key): "ArrowUp" | "ArrowDown" | undefined {
  if (key.key === "ArrowUp" || key.key === "ArrowDown") return key.key
  if (!key.ctrl) return undefined
  return key.key === "p" ? "ArrowUp" : key.key === "n" ? "ArrowDown" : undefined
}

/**
 * A `:` or search prompt the core opened with `openDialog`. The engine feeds it keys and a UI can render `view()`.
 * The line editing is done here, since the core only sees the text. The core gets the key events it reacts to:
 * history and cancel (key-down), and every edit (key-up). `run` wraps the callbacks in a shim operation so the edits they
 * make reach the host.
 */
export class CommandLine {
  ended = false
  private readonly input = new LineInput()
  private readonly onKeyDown: Function | undefined
  private readonly onKeyUp: Function | undefined

  constructor(
    readonly prefix: string,
    private readonly callback: ((value?: string) => void) | undefined,
    options: DialogOptions,
    private readonly run: (fn: () => void) => void,
    private readonly submitted: (prefix: string, value: string) => void = () => {},
    /** Forgets where in the history the line was recalled from, once the user edits it. */
    private readonly resetHistory: () => void = () => {},
  ) {
    this.input.set(options.value ?? "")
    this.onKeyDown = options.onKeyDown
    this.onKeyUp = options.onKeyUp
  }

  get value(): string {
    return this.input.value
  }

  view(): CommandLineView {
    return { prefix: this.prefix, value: this.input.value, cursor: this.input.cursor }
  }

  /** The close function the core receives. With a string it replaces the input (history), else it ends the prompt. */
  readonly close = (value?: string) => {
    if (typeof value === "string") this.input.set(value)
    else this.ended = true
  }

  feed(key: Key) {
    this.run(() => this.dispatch(key))
  }

  private dispatch(key: Key) {
    if (key.key === "Enter") return this.submit(key)
    if (isCancel(key)) return this.interrupt("Escape", key)
    const history = historyName(key)
    if (history) return this.recall(history, { ...key, ctrl: false })
    const result = this.input.apply(key)
    if (result === "empty") return this.interrupt("Backspace", key)
    if (result === "edit") this.edited(key)
  }

  /** Typing after a recall starts over, like Vim: Up and Down match what is typed, not the old position. */
  private edited(key: Key) {
    this.resetHistory()
    this.keyUp(key.key, key)
  }

  /** Enter on an empty `:` line does nothing, like Vim, instead of running the empty command. */
  private submit(key: Key) {
    if (this.prefix === ":" && !this.input.value.trim()) return this.interrupt("Escape", key)
    this.ended = true
    this.callback?.(this.input.value)
    this.submitted(this.prefix, this.input.value)
  }

  /** Esc, Ctrl-C and Backspace on an empty line go to the core, which closes the prompt. */
  private interrupt(name: string, key: Key) {
    this.onKeyDown?.(keyEvent(name, key, this.target()), this.input.value, this.close)
    this.ended = true
  }

  /** The core keeps the history. A `:` prompt answers the key-down of Up or Down by replacing the line, a search prompt the key-up. */
  private recall(name: string, key: Key) {
    this.onKeyDown?.(keyEvent(name, key, this.target()), this.input.value, this.close)
    this.keyUp(name, key)
  }

  private keyUp(name: string, key: Key) {
    this.onKeyUp?.(keyEvent(name, key, this.target()), this.input.value, this.close)
  }

  private target() {
    return { value: this.input.value, selectionEnd: this.input.cursor, selectionStart: this.input.cursor }
  }
}
