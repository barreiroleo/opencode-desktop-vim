import type { Span } from "../../core/ports"
import { YankFlash, type Schedule } from "../../core/yank-flash"

/** What a yank highlights briefly. The yank operator reports the spans it copied. */
export class CmYankFlash {
  readonly flash: YankFlash
  private yanked: Span[] = []

  constructor(onEnd: () => void, schedule?: Schedule) {
    this.flash = new YankFlash(onEnd, schedule)
  }

  /** The spans a yank copied. They flash once the key has been applied. */
  note(spans: Span[]) {
    this.yanked = spans
  }

  /** Before a key runs. */
  before() {
    this.yanked = []
  }

  /** After a key ran: starts the flash if it was a yank. */
  after() {
    if (this.yanked.length) this.flash.start(this.yanked)
    this.yanked = []
  }
}
