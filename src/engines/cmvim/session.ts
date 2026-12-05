import { initVim, type CM5EditorInterface, type Vim, type vimState } from "@replit/codemirror-vim-core"
import { minimalEdit, type Replacement } from "../../core/diff"
import type { HostEditor, Mode, Snapshot } from "../../core/ports"
import { defineMotions, type MotionFlags } from "./motions"
import { Pos } from "./pos"
import { CmShim, type Range, type ShimHooks } from "./shim"
import { CM } from "./statics"

/** Normal-mode carets sit on a character, never past the end of a non-empty line. */
export function clampNormal(text: string, offset: number): number {
  const at = Math.max(0, Math.min(offset, text.length))
  const atLineEnd = at === text.length || text[at] === "\n"
  return atLineEnd && at > 0 && text[at - 1] !== "\n" ? at - 1 : at
}

export const copyRanges = (ranges: Range[]): Range[] =>
  ranges.map((r) => ({ anchor: new Pos(r.anchor.line, r.anchor.ch), head: new Pos(r.head.line, r.head.ch) }))

/**
 * One vim core running over a shim of the host's text. The host stays the source of truth: the shim is reloaded
 * from it before each key, and what the core changed goes back as one replace and one caret move.
 */
export class CmSession {
  readonly Vim: Vim
  readonly cm: CmShim
  /** The text the shim and the host agreed on last. */
  baseline = ""
  /** Where the host caret was left, to tell if the user moved it. */
  lastCursor = -1
  /** What the engine tells the motions it overrides about the key it runs. */
  readonly flags: MotionFlags = { plainQuote: false }
  /** The editor of the key being handled. The core reaches for it when it needs history. */
  host: HostEditor | undefined

  constructor(hooks: ShimHooks, defaultMode: Mode) {
    this.Vim = initVim(CM)
    this.Vim.suppressErrorLogging = true
    this.cm = new CmShim(hooks)
    this.cm.state.vim = null
    defineMotions(this.Vim, this.flags)
    this.Vim.enterVimMode(this.api)
    if (defaultMode === "insert") this.key("i")
  }

  /** The shim typed as the interface the core takes. It implements the part of CM5 the core calls. */
  get api(): CM5EditorInterface {
    return this.cm as unknown as CM5EditorInterface
  }

  get vim(): vimState {
    return this.cm.state.vim!
  }

  mode(): Mode {
    const vim = this.vim
    if (vim.insertMode) return "insert"
    if (!vim.visualMode) return "normal"
    return vim.visualBlock ? "visual-block" : vim.visualLine ? "visual-line" : "visual"
  }

  /** No operator, count, register or key prefix is waiting. */
  idle(): boolean {
    const input = this.vim.inputState
    return !input.keyBuffer.length && !input.prefixRepeat.length && !input.motionRepeat.length && !input.operator && !input.registerName
  }

  /** Feeds one key to the core as one shim operation. */
  key(name: string) {
    this.operate(() => {
      this.Vim.multiSelectHandleKey(this.api, name, "user")
      this.keepOnCharacter()
    })
  }

  /** Leaving visual mode after `v$` puts the core's caret on the line break, where the host caret cannot be. */
  private keepOnCharacter() {
    if (this.vim.insertMode || this.vim.visualMode) return
    const { line, ch } = this.cm.getCursor()
    if (ch > 0 && ch === this.cm.getLine(line).length) this.cm.setCursor(line, ch - 1)
  }

  /** Runs `fn` as one shim operation. The core resets its own state when a command throws, and the shim reloads from the host. */
  operate(fn: () => unknown) {
    try {
      this.cm.operation(fn)
    } catch {
      if (this.host) this.load(this.host.snapshot())
    }
  }

  /** Replaces the shim's text and puts the cursor at the snapshot's. */
  load(snap: Snapshot) {
    this.cm.load(snap.text)
    this.baseline = snap.text
    const at = this.cm.posFromIndex(snap.cursor)
    this.cm.ranges = [{ anchor: at, head: new Pos(at.line, at.ch) }]
    this.cm.primary = 0
  }

  /** Re-reads the host before a key. A moved caret counts as external cursor activity, so column memory resets. */
  sync(snap: Snapshot) {
    if (snap.text !== this.baseline) {
      this.cm.load(snap.text)
      this.baseline = snap.text
    }
    // A visual head may rest on the line break (`v$`, a block through a short line), where normal mode would clamp it.
    const cursor = this.vim.insertMode || this.vim.visualMode ? snap.cursor : clampNormal(snap.text, snap.cursor)
    if (cursor === this.lastCursor) return
    if (!this.vim.visualMode) this.cm.setCursor(this.cm.posFromIndex(cursor))
    else this.moveVisualHead(cursor)
  }

  /** The core's charwise range includes the head character, so the range head is one past a caret at or after the anchor. */
  private moveVisualHead(cursor: number) {
    const { cm, vim } = this
    if (vim.visualLine || vim.visualBlock) return cm.setSelection(cm.getCursor("anchor"), cm.posFromIndex(cursor))
    const anchor = cm.indexFromPos(cm.getCursor("anchor"))
    const backward = cm.indexFromPos(cm.getCursor("head")) < anchor
    const from = backward ? anchor - 1 : anchor
    if (cursor >= from) cm.setSelection(cm.posFromIndex(from), cm.posFromIndex(cursor + 1))
    else cm.setSelection(cm.posFromIndex(from + 1), cm.posFromIndex(cursor))
  }

  /** Where the host caret goes: the visual head, the insert caret or the normal-mode cursor kept inside the line. */
  hostCursor(text: string): number {
    const vim = this.vim
    if (vim.visualMode && vim.sel) return this.cm.indexFromPos(vim.sel.head)
    const offset = this.cm.indexFromPos(this.cm.getCursor())
    return vim.insertMode ? offset : clampNormal(text, offset)
  }

  /** Writes what the core did to the host: one replace and one caret move. */
  applyTo(host: HostEditor): { before: string; edit: Replacement | undefined } {
    const before = this.baseline
    const text = this.cm.text
    const edit = minimalEdit(before, text)
    if (edit) host.replace(edit.from, edit.to, edit.text)
    this.baseline = text
    const cursor = this.hostCursor(text)
    if (edit || cursor !== host.snapshot().cursor) host.setCursor(cursor)
    this.lastCursor = cursor
    return { before, edit }
  }

  /** Undo and redo go through the host's native history. The shim reloads what the host holds afterwards. */
  history(redo: boolean) {
    const host = this.host
    if (!host || !(redo ? host.redo() : host.undo())) return
    const snap = host.snapshot()
    this.cm.load(snap.text)
    this.baseline = snap.text
    this.cm.setCursor(this.cm.posFromIndex(clampNormal(snap.text, snap.cursor)))
  }
}
