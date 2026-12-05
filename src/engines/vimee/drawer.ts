import type { VimContext } from "@vimee/core"
import type { Mode, Overlay } from "../../core/ports"
import { YANK_FLASH_MS, YankFlash, type Schedule } from "../../core/yank-flash"
import { render, type Span } from "./view"

export { YANK_FLASH_MS }

/** Draws the overlay for the engine's current state and owns the yank flash that fades out by itself. */
export class Drawer {
  private readonly flash: YankFlash
  private lastText = ""

  constructor(
    private readonly overlay: Overlay,
    private readonly state: () => VimContext,
    schedule?: Schedule,
  ) {
    this.flash = new YankFlash(() => this.redraw(this.lastText), schedule)
  }

  redraw(text: string) {
    this.lastText = text
    const vim = this.state()
    const mode = vim.mode as Mode
    if (mode !== "normal") this.flash.cancel()
    render(this.overlay, { mode, text, cursor: vim.cursor, anchor: vim.visualAnchor, yank: this.flash.spans })
  }

  startFlash(spans: readonly Span[]) {
    this.flash.start(spans)
  }

  cancelFlash() {
    this.flash.cancel()
  }

  clear() {
    this.flash.cancel()
    this.overlay.clear()
  }
}
