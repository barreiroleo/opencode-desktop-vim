// Design adapted from opencode-vim (MIT, Tarquinen), src/vim/vimee.ts. See THIRD_PARTY_NOTICES.md.
import { createInitialContext, resetContext, type VimContext } from "@vimee/core"
import type { Clipboard, HostEditor, Key, Mode, Overlay, Snapshot, VimEngine } from "../../core/ports"
import { MotionBuffer, clampNormal, offsetOf, positionOf } from "./buffer"
import { ColumnMemory } from "./column"
import { minimalEdit } from "./diff"
import { HistoryRecall } from "./history-recall"
import { changeWithInsert, type InsertEntry } from "./insert-record"
import { isCommandLineKey, isEscape, toVimKey, type VimKey } from "./keys"
import { processKey, type Step } from "./process-key"
import { graphemes } from "../../hosts/codec"
import { collapseChange } from "./undo-group"
import { PutFlow } from "./put-flow"
import { clipboardWrites } from "./registers"
import { textObjectAlias } from "./text-objects"
import { flashSpan, render, type Span } from "./view"

export const YANK_FLASH_MS = 250

export interface VimeeDeps {
  clipboard: Clipboard
  overlay: Overlay
  defaultMode?: Mode
  /** Runs `fn` after `ms` and returns a canceller. Defaults to setTimeout. */
  schedule?: (fn: () => void, ms: number) => () => void
}

const MODES = new Set<string>(["normal", "insert", "visual", "visual-line"])

const defaultSchedule = (fn: () => void, ms: number) => {
  const timer = setTimeout(fn, ms)
  return () => clearTimeout(timer)
}

export class VimeeEngine implements VimEngine {
  private vim: VimContext
  private insert: InsertEntry | undefined
  private readonly column = new ColumnMemory()
  private readonly recall = new HistoryRecall()
  private readonly puts: PutFlow
  private flash: { span: Span; cancel: () => void } | undefined
  private lastCursor = -1
  private lastText = ""

  constructor(private readonly deps: VimeeDeps) {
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
    this.cancelFlash()
    this.vim = { ...resetContext(this.vim), mode }
    this.insert = undefined
    this.column.reset()
    this.recall.clear()
    this.deps.overlay.clear()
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
    return this.handleCommand(key, host)
  }

  private handleInsert(key: VimKey, host: HostEditor): { consumed: boolean } {
    if (!isEscape(key)) return { consumed: false }
    this.leaveInsert(host)
    return { consumed: true }
  }

  private leaveInsert(host: HostEditor) {
    if (this.insert?.origin !== undefined) collapseChange(host, this.insert.origin)
    const snap = host.snapshot()
    const lastChange = this.insert ? changeWithInsert(this.insert, snap.text) : this.vim.lastChange
    const moveLeft = snap.cursor > 0 && snap.text[snap.cursor - 1] !== "\n"
    const cursor = clampNormal(snap.text, moveLeft ? snap.cursor - 1 : snap.cursor)
    if (cursor !== snap.cursor) host.setCursor(cursor)
    this.insert = undefined
    this.vim = {
      ...resetContext(this.vim),
      mode: "normal",
      cursor: positionOf(snap.text, cursor),
      lastChange,
      pendingChange: [],
    }
    this.lastCursor = cursor
    this.column.reset()
    this.redraw(snap.text)
  }

  private handleCommand(key: VimKey, host: HostEditor): { consumed: boolean } {
    const snap = host.snapshot()
    this.syncFromHost(snap.text, snap.cursor)
    if (isCommandLineKey(key.name)) return this.ignore(snap.text)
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
    if (normal && this.canUndo() && key.ctrl) return this.undoRedo(true, host)
    if (key.ctrl) return { consumed: false }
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
    for (let count = this.vim.count || 1; count > 0; count--) {
      if (!(redo ? host.redo() : host.undo())) break
    }
    const snap = host.snapshot()
    const cursor = clampNormal(snap.text, snap.cursor)
    if (cursor !== snap.cursor) host.setCursor(cursor)
    this.vim = { ...resetContext(this.vim), cursor: positionOf(snap.text, cursor) }
    this.lastCursor = cursor
    this.column.reset()
    this.redraw(snap.text)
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
    this.insert = ctx.mode === "insert" ? (this.insert ?? { text, cursor, keys: ctx.pendingChange, origin: edit ? snap.text : undefined }) : undefined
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
    const span = flashSpan(before, key, step, ctx, oldText, text)
    if (!span) return
    this.cancelFlash()
    this.flash = { span, cancel: (this.deps.schedule ?? defaultSchedule)(() => this.endFlash(), YANK_FLASH_MS) }
  }

  private endFlash() {
    this.flash = undefined
    this.redraw(this.lastText)
  }

  private cancelFlash() {
    this.flash?.cancel()
    this.flash = undefined
  }

  private redraw(text: string) {
    this.lastText = text
    const mode = this.vim.mode as Mode
    if (mode !== "normal") this.cancelFlash()
    render(this.deps.overlay, { mode, text, cursor: this.vim.cursor, anchor: this.vim.visualAnchor, yank: this.flash?.span })
  }
}
