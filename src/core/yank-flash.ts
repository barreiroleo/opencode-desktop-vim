import type { Span } from "./ports"

export const YANK_FLASH_MS = 250

/** How long a host without a range highlight shows the note of a yank. */
export const YANK_NOTE_MS = 800

export type Schedule = (fn: () => void, ms: number) => () => void

const defaultSchedule: Schedule = (fn, ms) => {
  const timer = setTimeout(fn, ms)
  return () => clearTimeout(timer)
}

/** The spans a yank highlights until a timer fires. Engines draw `spans` with the rest of the overlay and redraw on `onEnd`. */
export class YankFlash {
  private active: { spans: readonly Span[]; cancel: () => void } | undefined

  constructor(
    private readonly onEnd: () => void,
    private readonly schedule: Schedule = defaultSchedule,
  ) {}

  get spans(): readonly Span[] | undefined {
    return this.active?.spans
  }

  start(spans: readonly Span[]) {
    this.cancel()
    this.active = {
      spans,
      cancel: this.schedule(() => {
        this.active = undefined
        this.onEnd()
      }, YANK_FLASH_MS),
    }
  }

  cancel() {
    this.active?.cancel()
    this.active = undefined
  }
}
