import type { HostView, KeyResult } from "./key-result"
import { PASS } from "./key-result"
import { routeKey, type KeyRoute } from "./key-policy"
import type { HostCommand, Key, Mode, VimEngine } from "./ports"
import { RecordingHost } from "./recording/recording-host"

export interface KeyControllerDeps {
  engine: VimEngine
  /** Called whenever the engine's mode may have changed, with the new mode. */
  onMode?: (mode: Mode) => void
  /** Edits the engine makes after its key returned (a clipboard read that finished). The host applies them as a late edit. */
  onDeferred?: (result: KeyResult) => void
  visibleLines?: number
}

/**
 * Routes one key at a time to the engine, with no DOM and no host: `onKey` takes the key and a read-only view of
 * the composer and answers with a KeyResult. The host applies the result inside the same key event.
 */
export class KeyController {
  private readonly host: RecordingHost
  private enabled = true
  private focused = false
  private published: Mode
  /** What the last handled key left, to tell when the user moved the caret or edited the text on their own. */
  private left: { text: string; caret: number } | undefined

  constructor(private readonly deps: KeyControllerDeps) {
    this.host = new RecordingHost({ onDeferred: deps.onDeferred, visibleLines: deps.visibleLines })
    this.published = deps.engine.mode()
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
    this.focused = false
    this.publish()
  }

  /** Back to the default mode, e.g. after navigating to another session. */
  reset() {
    this.deps.engine.reset()
    this.focused = false
    this.left = undefined
    this.publish()
  }

  onKey(key: Key, view: HostView): KeyResult {
    if (!this.enabled || view.composing) return PASS
    this.host.begin(view)
    this.sync(view)
    const result = this.run(this.route(key, view), key)
    this.left = this.host.position()
    this.publish()
    return result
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
    return this.host.finish(true)
  }

  private engineKey(key: Key): KeyResult {
    const { engine } = this.deps
    const insertBefore = engine.mode() === "insert"
    const { consumed } = engine.handleKey(key, this.host)
    const insert = engine.mode() === "insert"
    // A change, or an insert session, is where one `u` goes back to.
    if (!insertBefore && (this.host.edited || insert)) this.host.markChange()
    return this.host.finish(consumed)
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
