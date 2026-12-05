export const COMPOSER = '[data-component="composer"]'
export const CONTROLS = '[data-slot="composer-controls"]'
export const ACTIONS = '[data-slot="composer-actions"]'

/**
 * Tells the plugin's overlays when the composer they are measured from may have moved or changed: window resize,
 * scrolling, a size change of the composer, its toolbar or its ancestors, and the hover and focus that reveal hidden toolbar
 * controls. The app's DOM is only read and listened to.
 */
export class ComposerAnchor {
  private editor: HTMLElement | undefined
  private target: HTMLElement | undefined
  private observer: ResizeObserver | undefined
  private readonly events = ["pointerenter", "pointerleave", "focusin", "focusout"] as const

  constructor(
    private readonly win: Window,
    private readonly onChange: () => void,
  ) {
    win.addEventListener("resize", onChange)
    // Capture, so scrolling any ancestor of the composer is seen.
    win.addEventListener("scroll", onChange, true)
  }

  /** The composer of the attached editor, when there is one. */
  get composer(): HTMLElement | undefined {
    return this.editor?.closest<HTMLElement>(COMPOSER) ?? undefined
  }

  /** The composer is on screen: its editor is still in the document and the composer has a size. */
  get visible(): boolean {
    return !!this.editor?.isConnected && (this.composer?.getBoundingClientRect().width ?? 0) > 0
  }

  attach(editor: HTMLElement | undefined) {
    if (editor === this.editor) return
    this.stop()
    this.editor = editor
    this.start(this.composer)
    this.onChange()
  }

  dispose() {
    this.stop()
    this.win.removeEventListener("resize", this.onChange)
    this.win.removeEventListener("scroll", this.onChange, true)
  }

  private start(composer: HTMLElement | undefined) {
    this.target = composer
    if (!composer) return
    for (const type of this.events) composer.addEventListener(type, this.onChange)
    if (typeof ResizeObserver === "undefined") return
    this.observer = new ResizeObserver(this.onChange)
    const controls = composer.querySelector<HTMLElement>(CONTROLS)
    for (const el of [composer, controls, controls?.firstElementChild]) if (el) this.observer.observe(el)
    // A centered composer with a maximum width moves without resizing when the sidebar toggles, but its ancestors resize.
    for (let el = composer.parentElement; el && el !== this.win.document.body; el = el.parentElement) this.observer.observe(el)
  }

  private stop() {
    for (const type of this.events) this.target?.removeEventListener(type, this.onChange)
    this.observer?.disconnect()
    this.observer = undefined
    this.target = undefined
  }
}
