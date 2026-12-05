import { HistoryRecall } from "../../core/history-recall"
import type { Clipboard, CommandLineView, Feature, HostEditor, Key, Mode, Overlay, Snapshot, VimEngine } from "../../core/ports"
import { BlockPlan } from "./block-plan"
import { ExCaret } from "./ex-caret"
import { EofDelete } from "./eof-delete"
import { ClipboardBridge } from "./clipboard-bridge"
import { DialogHost } from "./dialog-host"
import { InsertTyping } from "./insert-typing"
import { swallowsAlt, vimName } from "./keys"
import type { Schedule } from "../../core/yank-flash"
import { CmYankFlash } from "./yank-flash"
import { YankOperator } from "./yank-operator"
import { drawOverlay } from "./overlay-draw"
import { PutFlow } from "./put-flow"
import { PasteCaret } from "./paste-caret"
import { quoteAlias } from "./quote-alias"
import { CmSession, clampNormal } from "./session"

export interface CmVimDeps {
  clipboard: Clipboard
  overlay: Overlay
  defaultMode?: Mode
  /** Messages the core would show in its status bar, such as search misses and ex errors. */
  onMessage?: (message: string) => void
  /** Times the yank flash. Defaults to setTimeout. */
  schedule?: Schedule
}

/** The core implements all of them. `z` commands only scroll and fold, which a prompt does not have. */
const FEATURES: ReadonlySet<Feature> = new Set(["commandLine", "search", "gCommands"])

/**
 * The vim engine of @replit/codemirror-vim-core, running over a CM5 shim of the host's text (see session.ts).
 * It decides what the host owns (submit, history, Ctrl-J, native insert typing, undo) and hands everything else to the core.
 */
export class CmVimEngine implements VimEngine {
  private session: CmSession
  private readonly typing = new InsertTyping()
  private readonly bridge: ClipboardBridge
  private readonly puts: PutFlow
  private readonly recall = new HistoryRecall()
  private readonly dialogs: DialogHost
  private readonly yankFlash: CmYankFlash
  private readonly yank: YankOperator
  private readonly block = new BlockPlan()
  private readonly pasteCaret = new PasteCaret()
  private readonly eofDelete = new EofDelete()
  private readonly exCaret = new ExCaret()

  constructor(private readonly deps: CmVimDeps) {
    this.bridge = new ClipboardBridge(deps.clipboard)
    this.yankFlash = new CmYankFlash(() => this.redraw(), deps.schedule)
    this.yank = new YankOperator((spans) => this.yankFlash.note(spans))
    this.dialogs = new DialogHost({
      operate: (fn) => this.operate(fn),
      notify: (message) => deps.onMessage?.(message),
      submitted: (prefix, value) => prefix === ":" && this.exCaret.settle(this.session, value),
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
        notify: (message) => this.deps.onMessage?.(message),
      },
      this.deps.defaultMode ?? "insert",
    )
    this.eofDelete.hook(session.Vim)
    this.bridge.hook(session.Vim)
    this.yank.install(session.Vim)
    return session
  }

  // ---- port: state ----
  mode(): Mode {
    return this.session.mode()
  }

  pending(): boolean {
    return !this.session.idle() || this.dialogs.isOpen
  }

  supports(feature: Feature): boolean {
    return FEATURES.has(feature)
  }

  commandLine(): CommandLineView | undefined {
    return this.dialogs.view()
  }

  register(name: string): string | undefined {
    return this.session.Vim.getRegisterController().registers[name]?.toString() || undefined
  }

  // ---- port: lifecycle ----
  focus(host: HostEditor): void {
    const s = this.session
    s.host = host
    const snap = host.snapshot()
    s.load(snap)
    if (s.vim.insertMode) return this.typing.begin(s, snap.text)
    const cursor = clampNormal(snap.text, snap.cursor)
    if (cursor !== snap.cursor) host.setCursor(cursor)
    s.lastCursor = cursor
    this.redraw()
  }

  suspend(): void {
    this.dialogs.cancel()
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
    this.puts.cancel()
    this.yankFlash.flash.cancel()
    this.typing.clear()
    this.block.cancel()
    this.recall.clear()
    this.bridge.reset()
    this.session = this.boot()
    this.deps.overlay.clear()
  }

  // ---- port: keys ----
  handleKey(key: Key, host: HostEditor): { consumed: boolean } {
    this.session.host = host
    if (this.dialogs.isOpen) {
      this.dialogs.feed(key)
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
    this.typing.leave(this.session, host, (entryText) => this.block.finish(this.session, host, entryText))
    this.bridge.flush(host)
    this.redraw()
    return { consumed: true }
  }

  private handleCommand(key: Key, rawName: string, host: HostEditor): { consumed: boolean } {
    const snap = host.snapshot()
    this.session.sync(snap)
    const idle = this.session.idle()
    const normal = !this.session.vim.visualMode
    if (normal && idle && rawName === "<Esc>") return { consumed: false }
    if (normal && idle && rawName === "<CR>") return this.submit(host)
    if (normal && idle && rawName === "U") return this.lineUndoUnsupported()
    if (normal && idle && !key.ctrl && (rawName === "j" || rawName === "k") && this.recall.canBrowse(snap.text)) {
      return this.browse(rawName, host, snap.text)
    }
    this.recall.clear()
    const name = quoteAlias(this.session, rawName)
    if (this.isPut(name)) return this.puts.start(name, host, snap)
    this.run(name, host)
    return { consumed: true }
  }

  /** Line undo (`U`) would need the history of the line, which the host's native undo does not keep. */
  private lineUndoUnsupported() {
    this.deps.onMessage?.("Not supported: U")
    return { consumed: true }
  }

  private submit(host: HostEditor) {
    this.recall.clear()
    host.dispatch("submit")
    return { consumed: true }
  }

  private browse(name: "j" | "k", host: HostEditor, text: string) {
    host.setCursor(name === "k" ? 0 : text.length)
    host.dispatch(name === "k" ? "history.previous" : "history.next")
    this.recall.browsed(host.snapshot().text)
    return { consumed: true }
  }

  /** `p`, `P` and `.` repeating a put read the clipboard first. A register or operator in front means a different command. */
  private isPut(name: string): boolean {
    const { vim } = this.session
    if (vim.insertMode || vim.inputState.registerName || vim.inputState.operator) return false
    if (name === "p" || name === "P") return true
    return name === "." && (vim.lastEditActionCommand as { action?: string } | undefined)?.action === "paste"
  }

  // ---- running a key through the core ----
  private run(name: string, host: HostEditor) {
    this.yankFlash.before()
    this.yank.before(this.session)
    this.block.before(this.session, name)
    this.pasteCaret.before(this.session)
    this.session.key(name)
    this.pasteCaret.settle(this.session, name === ".")
    this.block.begin(this.session)
    this.commit(host)
  }

  /** Runs what the prompt's callbacks do, then applies the edits they made. */
  private operate(fn: () => void) {
    this.session.operate(fn)
    if (this.session.host) this.commit(this.session.host)
  }

  private commit(host: HostEditor) {
    this.eofDelete.settle(this.session)
    const { edit, before } = this.session.applyTo(host)
    this.bridge.flush(host)
    this.typing.track(this.session, edit ? before : undefined)
    this.yankFlash.after()
    this.redraw()
  }

  private redraw() {
    if (this.session.mode() !== "normal") this.yankFlash.flash.cancel()
    drawOverlay(this.deps.overlay, this.session, this.yankFlash.flash.spans)
  }
}
