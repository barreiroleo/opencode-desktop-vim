// Design adapted from opencode-vim (MIT, Tarquinen), src/vim/vimee.ts. See THIRD_PARTY_NOTICES.md.
import { createInitialContext, resetContext, type VimContext } from "@vimee/core"
import type { Clipboard, HostEditor, Key, Mode, Overlay, Snapshot, VimEngine } from "../../core/ports"
import { MotionBuffer, clampNormal, offsetOf, positionOf } from "./buffer"
import { ColumnMemory } from "./column"
import { minimalEdit } from "./diff"
import { HistoryRecall } from "./history-recall"
import { Drawer, YANK_FLASH_MS } from "./drawer"
import { leaveInsert, undoRedo, type Landed } from "./host-steps"
import { enterInsert, type InsertEntry } from "./insert-record"
import { asMotion, isCommandLineKey, isEscape, isLineBreakChord, isVisualBlockChord, toVimKey, type VimKey } from "./keys"
import { processKey, type Step } from "./process-key"
import { graphemes } from "../../hosts/codec"
import { PutFlow } from "./put-flow"
import { clipboardWrites } from "./registers"
import { textObjectAlias } from "./text-objects"
import { flashSpans } from "./view"

export { YANK_FLASH_MS }

export interface VimeeDeps {
  clipboard: Clipboard
  overlay: Overlay
  defaultMode?: Mode
  /** Runs `fn` after `ms` and returns a canceller. Defaults to setTimeout. */
  schedule?: (fn: () => void, ms: number) => () => void
}

const MODES = new Set<string>(["normal", "insert", "visual", "visual-line", "visual-block"])

export class VimeeEngine implements VimEngine {
  private vim: VimContext
  private insert: InsertEntry | undefined
  private readonly column = new ColumnMemory()
  private readonly recall = new HistoryRecall()
  private readonly puts: PutFlow
  private readonly drawer: Drawer
  private lastCursor = -1

  constructor(private readonly deps: VimeeDeps) {
    this.drawer = new Drawer(deps.overlay, () => this.vim, deps.schedule)
    this.puts = new PutFlow(deps.clipboard, {
      setRegister: (text) => (this.vim = { ...this.vim, register: text }),
      execute: (key, host, snap) => this.execute(key, host, snap),
      handle: (key, host) => this.handle(key, host),
      isInsert: () => this.vim.mode === "insert",
    })
    this.vim = { ...createInitialContext({ line: 0, col: 0 }), mode: deps.defaultMode ?? "insert" }
  }

  mode(): Mode {
    return this.vim.mode as Mode
  }

  pending(): boolean {
    return !this.isIdle()
  }

  /** Insert typing is native, so a first insert that began before any key needs its entry snapshot taken here. */
  focus(host: HostEditor): void {
    const snap = host.snapshot()
    if (this.vim.mode === "insert") {
      this.insert = { text: snap.text, cursor: snap.cursor, keys: [] }
      return
    }
    this.syncFromHost(snap.text, snap.cursor)
    const cursor = clampNormal(snap.text, snap.cursor)
    if (cursor !== snap.cursor) host.setCursor(cursor)
    this.lastCursor = cursor
    this.redraw(snap.text)
  }

  suspend(): void {
    this.resetTo(this.vim.mode === "insert" ? "insert" : "normal")
  }

  reset(): void {
    this.resetTo(this.deps.defaultMode ?? "insert")
  }

  private resetTo(mode: Mode) {
    this.puts.cancel()
    this.vim = { ...resetContext(this.vim), mode }
    this.insert = undefined
    this.column.reset()
    this.recall.clear()
    this.drawer.clear()
  }

  handleKey(key: Key, host: HostEditor): { consumed: boolean } {
    const vimKey = toVimKey(key)
    if (!vimKey) return { consumed: this.swallowsText(key) }
    if (this.puts.reading) {
      this.puts.enqueue(vimKey, host)
      return { consumed: true }
    }
    return this.handle(vimKey, host)
  }

  /** Alt+character outside insert mode must not type its character, and has no command. */
  private swallowsText(key: Key): boolean {
    return key.alt && !key.ctrl && !key.meta && graphemes(key.key).length === 1 && this.vim.mode !== "insert"
  }

  private handle(key: VimKey, host: HostEditor): { consumed: boolean } {
    if (this.vim.mode === "insert") return this.handleInsert(key, host)
    return this.handleCommand(asMotion(key), host)
  }

  private handleInsert(key: VimKey, host: HostEditor): { consumed: boolean } {
    if (isLineBreakChord(key)) {
      host.lineBreak()
      return { consumed: true }
    }
    if (!isEscape(key)) return { consumed: false }
    this.leaveInsert(host)
    return { consumed: true }
  }

  private leaveInsert(host: HostEditor) {
    this.land(leaveInsert(host, this.vim, this.insert))
    this.insert = undefined
  }

  /** Adopts the state a host-driven step left behind and redraws. */
  private land(landed: Landed) {
    this.vim = landed.vim
    this.lastCursor = landed.cursor
    this.column.reset()
    this.drawer.redraw(landed.text)
  }

  private handleCommand(key: VimKey, host: HostEditor): { consumed: boolean } {
    const snap = host.snapshot()
    this.syncFromHost(snap.text, snap.cursor)
    if (isCommandLineKey(key.name, this.vim.phase)) return this.ignore(snap.text)
    const idle = this.isIdle()
    const normal = this.vim.mode === "normal"
    if (normal && idle && isEscape(key)) return { consumed: false }
    if (isEscape(key) && !idle) return this.cancelPending(snap.text)
    if (normal && idle && key.name === "Enter") return this.submit(host)
    if (normal && idle && !key.ctrl && (key.name === "j" || key.name === "k") && this.recall.canBrowse(snap.text)) {
      return this.browseHistory(key.name, host, snap.text)
    }
    this.recall.clear()
    if (normal && this.canUndo() && key.name === "u" && !key.ctrl) return this.undoRedo(false, host)
    const redo = key.ctrl && key.name === "r"
    if (normal && this.canUndo() && redo) return this.undoRedo(true, host)
    if (key.ctrl && !isVisualBlockChord(key)) return { consumed: false }
    if (this.needsClipboard(key)) return this.puts.start(key, host, snap)
    this.execute(key, host, snap)
    return { consumed: true }
  }

  private isIdle(): boolean {
    return this.vim.phase === "idle" && this.vim.count === 0 && this.vim.selectedRegister === null
  }

  /** `u` and Ctrl-r accept a count, unlike the other idle-only keys. */
  private canUndo(): boolean {
    return this.vim.phase === "idle" && this.vim.selectedRegister === null
  }

  private syncFromHost(text: string, cursor: number) {
    if (cursor !== this.lastCursor) this.column.reset()
    const offset = this.vim.mode === "insert" ? cursor : clampNormal(text, cursor)
    this.vim = { ...this.vim, cursor: positionOf(text, offset) }
  }

  private ignore(text: string): { consumed: boolean } {
    this.vim = resetContext(this.vim)
    this.redraw(text)
    return { consumed: true }
  }

  /** Vimee would take Esc as the character of a pending `f`/`t`/`r`, so cancel here. Visual mode stays. */
  private cancelPending(text: string): { consumed: boolean } {
    this.vim = { ...resetContext(this.vim), mode: this.vim.mode, visualAnchor: this.vim.visualAnchor }
    this.redraw(text)
    return { consumed: true }
  }

  private submit(host: HostEditor): { consumed: boolean } {
    this.recall.clear()
    host.dispatch("submit")
    return { consumed: true }
  }

  private browseHistory(key: "j" | "k", host: HostEditor, text: string): { consumed: boolean } {
    host.setCursor(key === "k" ? 0 : text.length)
    host.dispatch(key === "k" ? "history.previous" : "history.next")
    this.recall.browsed(host.snapshot().text)
    return { consumed: true }
  }

  private undoRedo(redo: boolean, host: HostEditor): { consumed: boolean } {
    this.land(undoRedo(host, this.vim, redo))
    return { consumed: true }
  }

  private needsClipboard(key: VimKey): boolean {
    const { phase, selectedRegister, lastChange } = this.vim
    if (phase !== "idle" || selectedRegister || this.vim.mode === "insert") return false
    if (key.name === "p" || key.name === "P") return true
    return key.name === "." && lastChange.some((token) => token === "p" || token === "P")
  }

  private execute(key: VimKey, host: HostEditor, snap: Snapshot) {
    const before = this.vim
    const buffer = new MotionBuffer(snap.text)
    const name = textObjectAlias(key.name, before) ?? key.name
    const step = processKey(before, buffer, name, key.ctrl)
    this.commit(host, snap, buffer.getContent(), step, before, name)
  }

  /** Applies a step to the host as one replace and one cursor move. */
  private commit(host: HostEditor, snap: Snapshot, text: string, step: Step, before: VimContext, key: string) {
    const ctx = MODES.has(step.ctx.mode) ? step.ctx : { ...resetContext(step.ctx), mode: "normal" as const }
    const edit = minimalEdit(snap.text, text)
    if (edit) host.replace(edit.from, edit.to, edit.text)
    const cursor = this.finalCursor(before, key, ctx, text)
    if (edit || cursor !== snap.cursor) host.setCursor(cursor)
    for (const text of clipboardWrites(step, host)) this.deps.clipboard.write(text).catch(() => undefined)
    this.updateFlash(before, key, step, ctx, snap.text, text)
    this.insert = ctx.mode === "insert" ? enterInsert(this.insert, ctx, before, key, { text, cursor, origin: edit ? snap.text : undefined }) : undefined
    this.vim = { ...ctx, cursor: positionOf(text, cursor) }
    this.lastCursor = cursor
    this.redraw(text)
  }

  private finalCursor(before: VimContext, key: string, ctx: VimContext, text: string): number {
    if (ctx.mode === "insert") return offsetOf(text, ctx.cursor)
    const position = this.column.apply(before, key, ctx.cursor, text)
    return clampNormal(text, offsetOf(text, position))
  }

  private updateFlash(before: VimContext, key: string, step: Step, ctx: VimContext, oldText: string, text: string) {
    const spans = flashSpans(before, key, step, ctx, oldText, text)
    if (spans?.length) this.drawer.startFlash(spans)
  }

  private redraw(text: string) {
    this.drawer.redraw(text)
  }
}
