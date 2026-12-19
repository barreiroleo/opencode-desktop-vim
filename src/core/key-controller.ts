import { Decorations, type DecorationWish } from "./decorations"
import type { ComposerDecorations, HostView, KeyResult } from "./key-result"
import { PASS } from "./key-result"
import { routeKey, type KeyRoute } from "./key-policy"
import type { HostCommand, Key, Mode, Span, VimEngine } from "./ports"
import { RecordingHost } from "./recording/recording-host"
import type { Schedule } from "./yank-flash"

export interface KeyControllerDeps {
  engine: VimEngine
  /** Called whenever the engine's mode may have changed, with the new mode. */
  onMode?: (mode: Mode) => void
  /** Edits the engine makes after its key returned (a clipboard read that finished). The host applies them as a late edit. */
  onDeferred?: (result: KeyResult) => void
  visibleLines?: number
  /**
   * Hosts that paint decorations. Without it nothing is computed, so a host without them sees no difference.
   * `push` reaches the host outside a key (a flash ending, a blur), and `schedule` times the flash.
   */
  decorations?: {
    push: (decor: ComposerDecorations) => void
    schedule?: Schedule
    /** Whether a yank flashes its range. */
    yankFlash: boolean
  }
}

/**
 * Routes one key at a time to the engine, with no DOM and no host: `onKey` takes the key and a read-only view of
 * the composer and answers with a KeyResult. The host applies the result inside the same key event.
 */
export class KeyController {
  private readonly host: RecordingHost
  private readonly decor: Decorations | undefined
  private enabled = true
  private focused = false
  private published: Mode
  /** What the last handled key left, to tell when the user moved the caret or edited the text on their own. */
  private left: { text: string; caret: number } | undefined
  /** The selection the last result asked the host to paint for a visual mode. It is the plugin's own, not the user's. */
  private painted: { anchor: number; focus: number } | undefined

  constructor(private readonly deps: KeyControllerDeps) {
    this.host = new RecordingHost({ onDeferred: deps.onDeferred && ((result) => this.deferred(result)), visibleLines: deps.visibleLines })
    this.published = deps.engine.mode()
    const { decorations } = deps
    if (decorations) this.decor = new Decorations(decorations.push, decorations.schedule)
  }

  mode(): Mode {
    return this.deps.engine.mode()
  }

  isEnabled(): boolean {
    return this.enabled
  }

  enable() {
    this.enabled = true
    this.focused = false
  }

  /** Total passthrough: the engine is suspended. */
  disable() {
    this.enabled = false
    this.blur()
  }

  /** The composer lost focus. */
  blur() {
    this.deps.engine.suspend()
    this.decor?.clear()
    this.focused = false
    this.publish()
  }

  /** Back to the default mode, e.g. after navigating to another session. */
  reset() {
    this.deps.engine.reset()
    this.focused = false
    this.left = undefined
    this.painted = undefined
    this.decor?.clear()
    this.publish()
  }

  /** The composer gained focus: the block caret of normal mode comes back. The engine left its visual modes on blur. */
  gainFocus() {
    if (this.enabled) this.decor?.show({ block: this.blockCaret(), visual: [], yank: [], search: this.searchRanges() })
  }

  onKey(key: Key, view: HostView): KeyResult {
    if (!this.enabled || view.composing) return PASS
    const seen = this.unpaint(view)
    // Text the user or the app changed on their own made the host drop the decorations.
    if (this.left && this.left.text !== view.text) this.decor?.invalidate()
    this.host.begin(seen)
    this.sync(seen)
    const result = this.run(this.route(key, seen), key)
    // A key the host lets through may edit natively, which drops the decorations after this result.
    if (!result.consume) this.decor?.invalidate()
    this.left = this.host.position()
    this.paint(result)
    this.publish()
    return result
  }

  /** Remembers the visual selection a result paints. A passed key leaves the host's selection as it was. */
  private paint(result: KeyResult) {
    if (!this.deps.engine.mode().startsWith("visual")) this.painted = undefined
    else if (result.selection) this.painted = result.selection.anchor === result.selection.focus ? undefined : result.selection
  }

  /**
   * A selection that is still the one the plugin painted is not the user's: the key sees the caret the engine
   * left, as if nothing was selected. Any other selection (a drag, Shift+Arrow) or caret move stays as it is.
   */
  private unpaint(view: HostView): HostView {
    const { painted, left } = this
    const { anchor, focus } = view.selection
    if (!painted || !left || painted.anchor !== anchor || painted.focus !== focus || left.text !== view.text) return view
    return { ...view, selection: { anchor: left.caret, focus: left.caret } }
  }

  private route(key: Key, view: HostView): KeyRoute {
    const { engine } = this.deps
    return routeKey({
      key,
      synthetic: false,
      composing: view.composing,
      keyCode: 0,
      enabled: this.enabled,
      mode: engine.mode(),
      enginePending: engine.pending(),
      commandLine: engine.commandLine?.() !== undefined,
      popoverOpen: view.popoverOpen,
    })
  }

  private run(route: KeyRoute, key: Key): KeyResult {
    if (route.kind === "dispatch") return this.dispatch(route.command)
    if (route.kind !== "engine") return this.host.finish(false)
    return this.engineKey(key)
  }

  /** Suggestion navigation has no counterpart in a key result: the key is swallowed so it never types. */
  private dispatch(command: HostCommand): KeyResult {
    this.host.dispatch(command)
    return this.decorated(this.host.finish(true), this.wish())
  }

  /** An edit that finished after its key. The host drops the decorations when it applies it, so they are sent again. */
  private deferred(result: KeyResult) {
    this.deps.onDeferred?.(result)
    if (!this.decor || !result.ops.length) return
    this.decor.invalidate()
    this.decor.show({ block: this.blockCaret(), visual: [], yank: [], search: this.searchRanges() })
  }

  private engineKey(key: Key): KeyResult {
    const { engine } = this.deps
    const insertBefore = engine.mode() === "insert"
    const { consumed } = engine.handleKey(key, this.host)
    const insert = engine.mode() === "insert"
    // A change, or an insert session, is where one `u` goes back to.
    if (!insertBefore && (this.host.edited || insert)) this.host.markChange()
    const wish = this.wish()
    return this.decorated(this.host.finish(consumed, engine.visualSelection?.()), wish)
  }

  /** The block caret of normal mode, and of visual block, whose engine selection is collapsed. `v` and `V` keep the native selection. */
  private blockCaret(): boolean {
    const mode = this.deps.engine.mode()
    return mode === "normal" || mode === "visual-block"
  }

  /** What the key leaves painted. Ranges come from the engine in units, and only while the key left the text as it was. */
  private wish(): DecorationWish | undefined {
    const { engine, decorations } = this.deps
    if (!this.decor || !decorations) return undefined
    const keep = !this.host.edited
    const visual = keep ? this.host.realRanges(engine.blockSpans?.() ?? []) : []
    const yank = keep && decorations.yankFlash ? this.host.realRanges(engine.yankedSpans?.() ?? []) : []
    return { block: this.blockCaret(), visual, yank, search: this.searchRanges() }
  }

  /**
   * The search matches as real ranges. The engine takes them from its own text, which is the shadow's once the key
   * ran, so they hold after an edit too. Insert mode types natively, so the engine's text can be behind.
   */
  private searchRanges(): Span[] {
    const { engine, decorations } = this.deps
    if (!decorations || engine.mode() === "insert") return []
    return this.host.realRanges(engine.searchSpans?.() ?? [])
  }

  /** A key the host lets through cannot carry decorations, so a change reaches it directly. */
  private decorated(result: KeyResult, wish: DecorationWish | undefined): KeyResult {
    // The host drops the decorations when it applies a text change, before it paints the ones of this result.
    if (result.consume && (result.ops.length || result.action)) this.decor?.invalidate()
    const decor = wish && this.decor?.update(wish)
    if (!decor) return result
    if (result.consume) return { ...result, decor }
    this.deps.decorations?.push(decor)
    return result
  }

  /** Tells the engine about a caret or text the user changed without it. In insert mode the host owns both. */
  private sync(view: HostView) {
    const { engine } = this.deps
    const { text, caret } = this.host.position()
    const moved = !this.left || this.left.text !== text || this.left.caret !== caret || view.selection.anchor !== view.selection.focus
    if (this.focused && (!moved || engine.mode() === "insert")) return
    const selection = this.host.selection()
    if (!this.focused || !selection || !engine.select) engine.focus(this.host)
    if (selection && engine.select) engine.select(selection, this.host)
    this.focused = true
  }

  private publish() {
    const mode = this.deps.engine.mode()
    if (mode === this.published) return
    this.published = mode
    this.deps.onMode?.(mode)
  }
}
