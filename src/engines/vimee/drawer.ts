import type { VimContext } from "@vimee/core"
import type { Mode, Overlay } from "../../core/ports"
import { render, type Span } from "./view"

export const YANK_FLASH_MS = 250

const defaultSchedule = (fn: () => void, ms: number) => {
  const timer = setTimeout(fn, ms)
  return () => clearTimeout(timer)
}

/** Draws the overlay for the engine's current state and owns the yank flash that fades out by itself. */
export class Drawer {
  private flash: { span: Span; cancel: () => void } | undefined
  private lastText = ""

  constructor(
    private readonly overlay: Overlay,
    private readonly state: () => VimContext,
    private readonly schedule: (fn: () => void, ms: number) => () => void = defaultSchedule,
  ) {}

  redraw(text: string) {
    this.lastText = text
    const vim = this.state()
    const mode = vim.mode as Mode
    if (mode !== "normal") this.cancelFlash()
    render(this.overlay, { mode, text, cursor: vim.cursor, anchor: vim.visualAnchor, yank: this.flash?.span })
  }

  startFlash(span: Span) {
    this.cancelFlash()
    this.flash = { span, cancel: this.schedule(() => this.endFlash(), YANK_FLASH_MS) }
  }

  cancelFlash() {
    this.flash?.cancel()
    this.flash = undefined
  }

  clear() {
    this.cancelFlash()
    this.overlay.clear()
  }

  private endFlash() {
    this.flash = undefined
    this.redraw(this.lastText)
  }
}
