import type { CommandLineView, Mode } from "./ports"

export type StatusMode = Mode | "replace"

/** What the user is told besides the mode. */
export interface Feedback {
  /** A transient message, e.g. an unsupported command. */
  message(text: string): void
  /** What stays until it is replaced by an empty text, e.g. `recording @a`. */
  notice(text: string): void
  /** The keys of a command waiting for more, like Vim's showcmd. Empty when none is. */
  keys(text: string): void
  /** Insert mode is suspended for one normal command (Ctrl-O). */
  oneShot(active: boolean): void
  /** The command line being typed, or undefined once it is closed. */
  commandLine(view: CommandLineView | undefined): void
}

export interface StatusView {
  mode: StatusMode
  keys: string
  message: string
  notice: string
  oneShot: boolean
  commandLine: CommandLineView | undefined
}

export const MESSAGE_MS = 2000

const sameLine = (a: CommandLineView | undefined, b: CommandLineView | undefined) =>
  a === b || (!!a && !!b && a.prefix === b.prefix && a.value === b.value && a.cursor === b.cursor)

const defaultSchedule = (fn: () => void, ms: number) => {
  const timer = setTimeout(fn, ms)
  return () => clearTimeout(timer)
}

/** What the mode indicator shows: the mode, the pending keys, and a message that fades by itself. */
export class StatusLine implements Feedback {
  private view: StatusView

  private cancelMessage: (() => void) | undefined

  constructor(
    mode: Mode,
    private readonly onChange: (view: StatusView) => void,
    private readonly schedule: (fn: () => void, ms: number) => () => void = defaultSchedule,
  ) {
    this.view = { mode, keys: "", message: "", notice: "", oneShot: false, commandLine: undefined }
  }

  get current(): StatusView {
    return this.view
  }

  setMode(mode: StatusMode) {
    this.update({ mode })
  }

  keys(text: string) {
    this.update({ keys: text })
  }

  oneShot(active: boolean) {
    this.update({ oneShot: active })
  }

  notice(text: string) {
    this.update({ notice: text })
  }

  /** Opening a command line clears the message line, as in Vim. */
  commandLine(view: CommandLineView | undefined) {
    if (sameLine(view, this.view.commandLine)) return
    if (view) this.dropMessage()
    this.update({ commandLine: view })
  }

  message(text: string, ms = MESSAGE_MS) {
    this.cancelMessage?.()
    this.update({ message: text })
    this.cancelMessage = this.schedule(() => this.update({ message: "" }), ms)
  }

  dispose() {
    this.cancelMessage?.()
  }

  private dropMessage() {
    this.cancelMessage?.()
    this.cancelMessage = undefined
    this.update({ message: "" })
  }

  private update(change: Partial<StatusView>) {
    const next = { ...this.view, ...change }
    if ((Object.keys(next) as Array<keyof StatusView>).every((key) => next[key] === this.view[key])) return
    this.view = next
    this.onChange(next)
  }
}
