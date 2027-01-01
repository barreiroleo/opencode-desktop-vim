import type { Clipboard, CommandLineView, HostEditor, Key, Mode, Overlay, Selection, Snapshot, Span, VimEngine } from "../../core/ports"
import { Corrections } from "./corrections"
import { ClipboardBridge } from "./clipboard-bridge"
import { DialogHost } from "./dialog-host"
import { installHostCommands } from "./host-commands"
import { HostKeys } from "./host-keys"
import { InsertTyping } from "./insert-typing"
import { swallowsAlt, vimName } from "./keys"
import type { Schedule } from "../../core/yank-flash"
import { CmYankFlash } from "./yank-flash"
import { YankOperator } from "./yank-operator"
import { drawOverlay, selectionSpans } from "./overlay-draw"
import { visualSelection } from "./visual-selection"
import { PutFlow, isPut } from "./put-flow"
import { vimMessage } from "./messages"
import { resetPromptHistory } from "./prompt"
import { SearchHighlight } from "./search-highlight"
import { SearchReport } from "./search-report"
import { quoteAlias } from "./quote-alias"
import { CmSession, clampNormal } from "./session"

export interface CmVimDeps {
  clipboard: Clipboard
  overlay: Overlay
  defaultMode?: Mode
  /** Messages the core would show in its status bar, such as search misses and ex errors. */
  onMessage?: (message: string) => void
  /** A brief note for a yank that ended in normal mode ("3 lines yanked"), the host's stand-in for flashing the range. */
  onYank?: (note: string) => void
  /** Times the yank flash. Defaults to setTimeout. */
  schedule?: Schedule
}

/**
 * The vim engine of @replit/codemirror-vim-core, running over a CM5 shim of the host's text (see session.ts).
 * It decides what the host owns (submit, history, Ctrl-J, native insert typing, undo) and hands everything else to the core.
 */
export class CmVimEngine implements VimEngine {
  private session: CmSession
  private readonly typing = new InsertTyping()
  private readonly bridge: ClipboardBridge
  private readonly puts: PutFlow
  private readonly dialogs: DialogHost
  private readonly yankFlash: CmYankFlash
  private readonly yank: YankOperator
  private readonly fixes = new Corrections()
  private readonly hostKeys = new HostKeys((message) => this.say(message))
  private readonly searches = new SearchReport()
  private highlight = new SearchHighlight()
  /** Whether a message was shown since the last prompt key. */
  private said = false
  /** What the last key yanked while ending in normal mode. */
  private yanked: readonly Span[] = []

  constructor(private readonly deps: CmVimDeps) {
    this.bridge = new ClipboardBridge(deps.clipboard)
    this.yankFlash = new CmYankFlash(() => this.redraw(), deps.schedule)
    this.yank = new YankOperator((spans, note) => this.yankFlash.note(spans, note))
    this.dialogs = new DialogHost({
      operate: (fn) => this.operate(fn),
      notify: (message) => this.say(message),
      submitted: (prefix, value) => this.submitted(prefix, value),
      resetHistory: (prefix) => resetPromptHistory(this.session.Vim, prefix),
    })
    this.puts = new PutFlow(deps.clipboard, {
      useClipboard: (text, linewise) => this.session.Vim.getRegisterController().unnamedRegister.setText(text, linewise),
      run: (name, host) => this.run(name, host),
      handle: (key, host) => this.handle(key, host),
      isInsert: () => this.session.vim.insertMode,
      lastWritten: () => this.bridge.last,
    })
    this.session = this.boot()
  }

  private boot(): CmSession {
    const session = new CmSession(
      {
        undo: () => this.session.history(false),
        redo: () => this.session.history(true),
        openDialog: (template, callback, options) => this.dialogs.open(template, callback, options),
        notify: (message) => this.say(message),
      },
      this.deps.defaultMode ?? "insert",
    )
    this.fixes.install(session.Vim)
    this.bridge.hook(session.Vim)
    this.yank.install(session.Vim)
    installHostCommands(session.Vim, () => this.hostKeys.submit(this.session.host))
    return session
  }

  /** A prompt was submitted. The core already ran it and may have said something, like a missed search. */
  private submitted(prefix: string, value: string) {
    if (prefix === ":") this.fixes.exLine(this.session, value)
    this.highlight.submitted(this.session, prefix, value)
    const echo = this.searches.submitted(this.session, prefix, value, this.said)
    if (echo) this.say(echo)
  }

  private say(message: string) {
    this.said = true
    this.deps.onMessage?.(vimMessage(message))
  }

  // ---- port: state ----
  mode(): Mode {
    return this.session.mode()
  }

  overwriting(): boolean {
    return !!this.session.cm.state.overwrite
  }

  pending(): boolean {
    return !this.session.idle() || this.dialogs.isOpen
  }

  visualSelection(): Selection | undefined {
    return visualSelection(this.session)
  }

  blockSpans(): readonly Span[] {
    return this.session.mode() === "visual-block" ? selectionSpans(this.session, "visual-block") : []
  }

  yankedSpans(): readonly Span[] {
    return this.yanked
  }

  searchSpans(): readonly Span[] {
    if (this.session.vim.insertMode) return []
    return this.highlight.spans(this.session, this.dialogs.view())
  }

  commandLine(): CommandLineView | undefined {
    return this.dialogs.view()
  }

  notice(): string {
    return this.dialogs.notice
  }

  register(name: string): string | undefined {
    return this.session.Vim.getRegisterController().registers[name]?.toString() || undefined
  }

  // ---- port: lifecycle ----
  focus(host: HostEditor): void {
    const s = this.session
    s.host = host
    const snap = host.snapshot()
    // A visual selection keeps its anchor while the caret moves, so a drag or a click extends it.
    if (s.vim.visualMode) {
      s.sync(snap)
      return this.redraw()
    }
    s.load(snap)
    if (s.vim.insertMode) {
      this.typing.begin(s, snap.text)
      return this.redraw()
    }
    const cursor = clampNormal(snap.text, snap.cursor)
    if (cursor !== snap.cursor) host.setCursor(cursor)
    s.lastCursor = cursor
    this.redraw()
  }

  suspend(): void {
    this.cancelPrompt()
    this.puts.cancel()
    this.yankFlash.flash.cancel()
    const s = this.session
    if (s.vim.insertMode) return
    s.operate(() => {
      if (s.vim.visualMode) s.Vim.exitVisualMode(s.api as never)
    })
    s.key("<Esc>")
    this.deps.overlay.clear()
  }

  reset(): void {
    this.dialogs.cancel()
    this.dialogs.notice = ""
    this.highlight = new SearchHighlight()
    this.puts.cancel()
    this.yankFlash.flash.cancel()
    this.typing.clear()
    this.fixes.block.cancel()
    this.hostKeys.clear()
    this.bridge.reset()
    this.session = this.boot()
    this.deps.overlay.clear()
  }

  // ---- port: keys ----
  handleKey(key: Key, host: HostEditor): { consumed: boolean } {
    this.session.host = host
    this.yanked = []
    if (this.dialogs.isOpen) {
      this.said = false
      this.dialogs.feed(key)
      if (!this.dialogs.isOpen) this.highlight.cancelled(this.session)
      return { consumed: true }
    }
    if (this.puts.reading) {
      this.puts.enqueue(key, host)
      return { consumed: true }
    }
    return this.handle(key, host)
  }

  private handle(key: Key, host: HostEditor): { consumed: boolean } {
    const insert = this.session.vim.insertMode
    const name = vimName(this.session.Vim, key, insert)
    if (!name) return { consumed: swallowsAlt(key, insert) }
    return insert ? this.handleInsert(key, name, host) : this.handleCommand(key, name, host)
  }

  private handleInsert(key: Key, name: string, host: HostEditor): { consumed: boolean } {
    if (key.ctrl && key.key === "j") {
      host.lineBreak()
      return { consumed: true }
    }
    if (name !== "<Esc>") return this.typing.overwrite(this.session, key, host)
    this.typing.leave(this.session, host, (entryText) => this.fixes.block.finish(this.session, host, entryText))
    this.bridge.flush(host)
    this.redraw()
    return { consumed: true }
  }

  private handleCommand(key: Key, rawName: string, host: HostEditor): { consumed: boolean } {
    const snap = host.snapshot()
    this.session.sync(snap)
    const idle = this.session.idle()
    const normal = !this.session.vim.visualMode
    if (normal && idle) {
      const result = this.hostKeys.handle(rawName, key, host, snap)
      if (result) return result
    }
    this.hostKeys.clear()
    const name = quoteAlias(this.session, rawName)
    if (isPut(this.session, name)) return this.puts.start(name, host, snap)
    this.run(name, host)
    return { consumed: true }
  }

  // ---- running a key through the core ----
  private run(name: string, host: HostEditor) {
    this.yankFlash.before()
    this.yank.before(this.session)
    this.fixes.before(this.session, name)
    this.said = false
    this.searches.before(this.session, name)
    const searchKey = this.highlight.before(this.session, name)
    this.session.key(name)
    this.highlight.after(this.session, name, searchKey)
    this.highlight.opened(this.session, this.dialogs.view())
    this.fixes.after(this.session, name)
    const echo = this.searches.after(this.session, name, this.said)
    if (echo) this.say(echo)
    this.commit(host)
  }

  /** Closes an open prompt without submitting it, and puts back the search it was previewing. */
  private cancelPrompt() {
    this.dialogs.cancel()
    this.highlight.cancelled(this.session)
  }

  /** Runs what the prompt's callbacks do, then applies the edits they made. */
  private operate(fn: () => void) {
    this.session.operate(fn)
    if (this.session.host) this.commit(this.session.host)
  }

  private commit(host: HostEditor) {
    this.fixes.beforeApply(this.session)
    const { edit, before } = this.session.applyTo(host)
    this.bridge.flush(host)
    this.typing.track(this.session, edit ? before : undefined)
    const yank = this.yankFlash.after()
    const normal = this.session.mode() === "normal"
    if (yank && normal) this.yanked = yank.spans
    // A yank that already said something ("3 lines yanked" into a register) keeps that message.
    if (yank && !this.said && normal) this.deps.onYank?.(yank.note)
    this.redraw()
  }

  private redraw() {
    if (this.session.mode() !== "normal") this.yankFlash.flash.cancel()
    drawOverlay(this.deps.overlay, this.session, this.yankFlash.flash.spans)
  }
}
