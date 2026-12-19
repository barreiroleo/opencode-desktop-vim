import type { Span } from "../../core/ports"
import { YankFlash, type Schedule } from "../../core/yank-flash"

/** What a yank highlights briefly. The yank operator reports the spans it copied. */
export class CmYankFlash {
  readonly flash: YankFlash
  private yanked: Span[] = []
  private note_ = ""

  constructor(onEnd: () => void, schedule?: Schedule) {
    this.flash = new YankFlash(onEnd, schedule)
  }

  /** The spans a yank copied. They flash once the key has been applied. */
  note(spans: Span[], note: string) {
    this.yanked = spans
    this.note_ = note
  }

  /** Before a key runs. */
  before() {
    this.yanked = []
  }

  /** After a key ran: starts the flash if it was a yank, and answers with the yank's note and spans. */
  after(): { note: string; spans: readonly Span[] } | undefined {
    if (!this.yanked.length) return undefined
    const yank = { note: this.note_, spans: this.yanked }
    this.flash.start(this.yanked)
    this.yanked = []
    return yank
  }
}
