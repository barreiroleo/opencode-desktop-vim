import { ComposerDomEditor, isHostEditing, isSynthetic } from "./composer-dom"
import { muteSpellcheck, restoreSpellcheck } from "./spellcheck"
import { CompositionGuard } from "../core/composition-guard"
import { routeKey } from "../core/key-policy"
import type { Key, Mode, VimEngine } from "../core/ports"

export const EDITOR_SELECTOR = '[data-component="composer-editor"]'

/** What the controller needs from the overlay beyond drawing: which editor it draws over. */
export interface OverlayBinding {
  attach(editor: HTMLElement | undefined): void
}

export interface ControllerDeps {
  engine: VimEngine
  overlay: OverlayBinding
  /** Called whenever the engine's mode may have changed, with the new mode. */
  onMode?: (mode: Mode) => void
  win?: Window
}

interface Bound {
  element: HTMLElement
  host: ComposerDomEditor
}

/** AltGr is reported as Ctrl+Alt on some platforms. It composes characters, so it is no modifier. */
/**
 * Input that types text on its own: IME and dead-key composition, spelling replacement and drops. Outside insert
 * mode it would put text into the editor behind the engine's back. Paste is not listed, since the host owns it.
 */
const TYPED_INPUT = new Set(["insertText", "insertCompositionText", "insertReplacementText", "insertFromDrop"])

const toKey = (event: KeyboardEvent): Key => {
  const altGr = event.getModifierState("AltGraph")
  return {
    key: event.key,
    ctrl: event.ctrlKey && !altGr,
    alt: event.altKey && !altGr,
    meta: event.metaKey,
    shift: event.shiftKey,
  }
}

/**
 * Routes keys of the composer editor to the engine. The app replaces the editor element when the user navigates
 * between sessions, so the host editor is bound to whichever element has focus.
 */
export class VimController {
  private readonly win: Window
  private bound: Bound | undefined
  private readonly composition = new CompositionGuard()
  private enabled = true
  private published: Mode

  constructor(private readonly deps: ControllerDeps) {
    this.win = deps.win ?? window
    this.published = deps.engine.mode()
  }

  start() {
    this.win.addEventListener("keydown", this.onKeyDown, true)
    this.win.addEventListener("beforeinput", this.onBeforeInput, true)
    this.win.addEventListener("compositionstart", this.onCompositionStart, true)
    this.win.addEventListener("compositionend", this.onCompositionEnd, true)
    this.win.addEventListener("focusin", this.onFocusIn, true)
    this.win.addEventListener("focusout", this.onFocusOut, true)
    this.win.addEventListener("mouseup", this.onMouseUp, true)
    this.syncFocused()
  }

  dispose() {
    this.win.removeEventListener("keydown", this.onKeyDown, true)
    this.win.removeEventListener("beforeinput", this.onBeforeInput, true)
    this.win.removeEventListener("compositionstart", this.onCompositionStart, true)
    this.win.removeEventListener("compositionend", this.onCompositionEnd, true)
    this.win.removeEventListener("focusin", this.onFocusIn, true)
    this.win.removeEventListener("focusout", this.onFocusOut, true)
    this.win.removeEventListener("mouseup", this.onMouseUp, true)
    this.unbind()
    this.deps.engine.suspend()
    this.deps.overlay.attach(undefined)
  }

  mode(): Mode {
    return this.deps.engine.mode()
  }

  isEnabled(): boolean {
    return this.enabled
  }

  enable() {
    this.enabled = true
    this.syncFocused()
  }

  /** Total passthrough: the engine is suspended and the overlay detached. */
  disable() {
    this.enabled = false
    this.deps.engine.suspend()
    this.deps.overlay.attach(undefined)
    this.publish()
  }

  /** Back to the default mode, e.g. after navigating to another session. */
  reset() {
    this.deps.engine.reset()
    this.syncFocused()
  }

  private syncFocused() {
    const element = this.editorOf(this.win.document.activeElement)
    if (this.enabled && element) this.focusEditor(element)
    this.publish()
  }

  private editorOf(target: EventTarget | null): HTMLElement | undefined {
    return target instanceof Element ? (target.closest<HTMLElement>(EDITOR_SELECTOR) ?? undefined) : undefined
  }

  private bind(element: HTMLElement): ComposerDomEditor {
    if (this.bound?.element !== element) {
      this.unbind()
      this.bound = { element, host: new ComposerDomEditor(element) }
    }
    // Also for an editor that stayed bound while Vim was off, which detached the overlay.
    this.deps.overlay.attach(this.enabled ? element : undefined)
    return this.bound.host
  }

  private unbind() {
    if (!this.bound) return
    restoreSpellcheck(this.bound.element)
    this.bound.host.dispose()
    this.bound = undefined
    this.deps.engine.suspend()
  }

  private focusEditor(element: HTMLElement) {
    this.deps.engine.focus(this.bind(element))
  }

  /** Spellcheck would underline words in a mode that does not type, so it is off outside insert mode. */
  private syncSpellcheck(mode: Mode) {
    if (!this.bound) return
    if (this.enabled && mode !== "insert") muteSpellcheck(this.bound.element)
    else restoreSpellcheck(this.bound.element)
  }

  private publish() {
    const mode = this.deps.engine.mode()
    this.syncSpellcheck(mode)
    if (mode === this.published) return
    this.published = mode
    this.deps.onMode?.(mode)
  }

  private readonly onFocusIn = (event: FocusEvent) => {
    const element = this.editorOf(event.target)
    if (!element || !this.enabled) return
    this.focusEditor(element)
    this.publish()
  }

  private readonly onFocusOut = (event: FocusEvent) => {
    const element = this.editorOf(event.target)
    if (!element || !this.enabled) return
    if (event.relatedTarget instanceof Node && element.contains(event.relatedTarget)) return
    this.deps.engine.suspend()
    this.publish()
  }

  /** A click moves the caret behind the engine's back, so the block caret must follow it. A drag or double click selects. */
  private readonly onMouseUp = (event: MouseEvent) => {
    const element = this.editorOf(event.target)
    if (!element || !this.enabled || this.deps.engine.mode() === "insert") return
    const host = this.bind(element)
    const selection = host.selection()
    if (selection && this.deps.engine.select) this.deps.engine.select(selection, host)
    else this.focusEditor(element)
    this.publish()
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    const element = this.editorOf(event.target)
    if (!element) return
    const host = this.bind(element)
    const { engine } = this.deps
    const route = routeKey({
      key: toKey(event),
      synthetic: isSynthetic(event),
      composing: event.isComposing || host.status().composing,
      keyCode: event.keyCode,
      enabled: this.enabled,
      mode: engine.mode(),
      enginePending: engine.pending(),
      commandLine: engine.commandLine?.() !== undefined,
      popoverOpen: host.status().popoverOpen,
    })
    if (route.kind === "dispatch") {
      host.dispatch(route.command)
      this.consume(event)
    } else if (route.kind === "engine" && engine.handleKey(toKey(event), host).consumed) {
      this.consume(event)
    }
    this.publish()
  }

  private readonly onCompositionStart = (event: Event) => {
    const element = this.editorOf(event.target)
    if (!element || !this.enabled || this.deps.engine.mode() === "insert") return
    this.composition.start(this.bind(element))
  }

  /** Composition cannot be cancelled, so what it typed outside insert mode is undone when it ends. */
  private readonly onCompositionEnd = (event: Event) => {
    const element = this.editorOf(event.target)
    if (!element || !this.enabled) return
    if (this.composition.end(this.bind(element))) this.focusEditor(element)
    this.publish()
  }

  /** Cancels the typed input that can be cancelled outside insert mode. Composition is handled when it ends. */
  private readonly onBeforeInput = (event: InputEvent) => {
    if (!this.enabled || this.deps.engine.mode() === "insert" || isHostEditing()) return
    if (this.editorOf(event.target) && TYPED_INPUT.has(event.inputType)) event.preventDefault()
  }

  private consume(event: Event) {
    event.preventDefault()
    event.stopImmediatePropagation()
  }
}
