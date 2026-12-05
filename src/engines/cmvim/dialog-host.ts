import type { CommandLineView, Key } from "../../core/ports"
import { CommandLine } from "./command-line"

const ESCAPE: Key = { key: "Escape", ctrl: false, alt: false, meta: false, shift: false }

export interface DialogDeps {
  /** Runs `fn` as one shim operation and applies its edits to the host. */
  operate(fn: () => void): void
  notify(message: string): void
  /** A prompt was submitted and the core ran it, inside the same operation. */
  submitted(prefix: string, value: string): void
  /** The line of this prefix was edited, so the history position it kept no longer applies. */
  resetHistory(prefix: string): void
}

/** The prompt the core opened for `:`, `/` or `?`, if one is open. Keys go to it instead of the core. */
export class DialogHost {
  private current: CommandLine | undefined

  constructor(private readonly deps: DialogDeps) {}

  get isOpen(): boolean {
    return !!this.current && !this.current.ended
  }

  view(): CommandLineView | undefined {
    return this.isOpen ? this.current!.view() : undefined
  }

  /** The core's `openDialog`. A dialog without a key handler is a message. */
  open(template: any, callback: any, options: any): (value?: string) => void {
    if (!options?.onKeyDown) {
      this.deps.notify(template?.textContent ?? "")
      return () => {}
    }
    const prefix = template?.querySelector?.("span")?.textContent ?? ""
    this.current = new CommandLine(prefix, callback, options, (fn) => this.deps.operate(fn), (p, v) => this.deps.submitted(p, v), () => this.deps.resetHistory(prefix))
    return this.current.close
  }

  feed(key: Key) {
    this.current?.feed(key)
    if (this.current?.ended) this.current = undefined
  }

  /** Lets the core close its prompt, so it keeps no half-open state. */
  cancel() {
    if (this.isOpen) this.current!.feed(ESCAPE)
    this.current = undefined
  }
}
