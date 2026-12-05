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

/**
 * A `:` or search prompt the core opened with `openDialog`. The engine feeds it keys and a UI can render `view()`.
 * `run` wraps the callbacks in a shim operation so the edits they make reach the host.
 */
export class CommandLine {
  value: string
  ended = false
  private readonly onKeyDown: Function | undefined
  private readonly onKeyUp: Function | undefined

  constructor(
    readonly prefix: string,
    private readonly callback: ((value?: string) => void) | undefined,
    options: DialogOptions,
    private readonly run: (fn: () => void) => void,
    private readonly submitted: (prefix: string, value: string) => void = () => {},
  ) {
    this.value = options.value ?? ""
    this.onKeyDown = options.onKeyDown
    this.onKeyUp = options.onKeyUp
  }

  view(): CommandLineView {
    return { prefix: this.prefix, value: this.value }
  }

  /** The close function the core receives. With a string it replaces the input (history, Ctrl-U), else it ends the prompt. */
  readonly close = (value?: string) => {
    if (typeof value === "string") this.value = value
    else this.ended = true
  }

  feed(key: Key) {
    this.run(() => this.dispatch(key))
  }

  private dispatch(key: Key) {
    if (key.key === "Enter") return this.submit()
    if (key.key === "Backspace" && this.value) return this.erase(key)
    const cancel = key.key === "Escape" || (key.ctrl && (key.key === "c" || key.key === "["))
    if (cancel || key.key === "Backspace" || (key.ctrl && key.key === "u")) return this.interrupt(key, cancel)
    if (key.key === "ArrowUp" || key.key === "ArrowDown") return this.up(key)
    if ([...key.key].length !== 1 || key.ctrl || key.alt || key.meta) return
    this.value += key.key
    this.up(key)
  }

  private submit() {
    this.ended = true
    this.callback?.(this.value)
    this.submitted(this.prefix, this.value)
  }

  private erase(key: Key) {
    this.value = this.value.slice(0, -1)
    this.up(key)
  }

  /** Esc, Ctrl-C, Ctrl-U and Backspace on an empty line go to the core, which closes or clears the prompt. */
  private interrupt(key: Key, cancel: boolean) {
    this.onKeyDown?.(keyEvent(cancel ? "Escape" : key.key, key, this.target()), this.value, this.close)
    if (cancel || key.key === "Backspace") this.ended = true
  }

  private up(key: Key) {
    this.onKeyUp?.(keyEvent(key.key, key, this.target()), this.value, this.close)
  }

  private target() {
    return { value: this.value, selectionEnd: this.value.length }
  }
}
