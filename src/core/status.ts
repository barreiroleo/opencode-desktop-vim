import type { Mode } from "./ports"

/** What the user is told besides the mode. */
export interface Feedback {
  /** A transient message, e.g. an unsupported command. */
  message(text: string): void
  /** The keys of a command waiting for more, like Vim's showcmd. Empty when none is. */
  keys(text: string): void
  /** Insert mode is suspended for one normal command (Ctrl-O). */
  oneShot(active: boolean): void
}

export interface StatusView {
  mode: Mode
  keys: string
  message: string
  oneShot: boolean
}

export const MESSAGE_MS = 1500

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
    this.view = { mode, keys: "", message: "", oneShot: false }
  }

  get current(): StatusView {
    return this.view
  }

  setMode(mode: Mode) {
    this.update({ mode })
  }

  keys(text: string) {
    this.update({ keys: text })
  }

  oneShot(active: boolean) {
    this.update({ oneShot: active })
  }

  message(text: string) {
    this.cancelMessage?.()
    this.update({ message: text })
    this.cancelMessage = this.schedule(() => this.update({ message: "" }), MESSAGE_MS)
  }

  dispose() {
    this.cancelMessage?.()
  }

  private update(change: Partial<StatusView>) {
    const next = { ...this.view, ...change }
    if ((Object.keys(next) as Array<keyof StatusView>).every((key) => next[key] === this.view[key])) return
    this.view = next
    this.onChange(next)
  }
}
