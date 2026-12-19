import { Pos } from "./pos"
import type { CmShim } from "./shim"
import { StringStream } from "./string-stream"

const WORD = /\w/
const CASELESS = /[一-鿿぀-ゟ゠-ヿ가-힯]/

const isWordChar = (ch: string) => WORD.test(ch) || (ch > "\x80" && (ch.toUpperCase() !== ch.toLowerCase() || CASELESS.test(ch)))

/** Commands the core runs by name. Undo and redo go to the host's own history, so they are one native step. */
const commands = {
  toggleLineComment() {},
  cursorCharLeft(cm: CmShim) {
    const head = cm.getCursor()
    if (head.ch > 0) cm.setCursor(head.line, head.ch - 1)
  },
  undo: (cm: CmShim) => cm.hooks.undo(),
  redo: (cm: CmShim) => cm.hooks.redo(),
  newlineAndIndent: (cm: CmShim) => cm.replaceSelection("\n" + /^\s*/.exec(cm.getLine(cm.getCursor().line))![0]),
  indentAuto() {},
  newlineAndIndentContinueComment: undefined,
  save: undefined,
}

/**
 * The CodeMirror constructor statics that `initVim` expects. The core only reads them, so the type is loose:
 * the shim is a plain object, not a CodeMirror 5 editor.
 */
/** The only parts of a DOM event that vim.js touches, so this file needs no DOM types. */
interface EventLike {
  preventDefault?(): void
  stopPropagation?(): void
}

export const CM: any = {
  isMac: false,
  Pos,
  StringStream,
  keys: {},
  isWordChar,
  addClass() {},
  rmClass() {},
  e_preventDefault: (e: EventLike) => e?.preventDefault?.(),
  e_stop: (e: EventLike) => {
    e?.preventDefault?.()
    e?.stopPropagation?.()
  },
  lookupKey() {},
  on: (emitter: any, type: string, f: Function) => (emitter.addEventListener ? emitter.addEventListener(type, f) : emitter.on(type, f)),
  off: (emitter: any, type: string, f: Function) => (emitter.removeEventListener ? emitter.removeEventListener(type, f) : emitter.off(type, f)),
  signal: (emitter: any, type: string, ...args: any[]) => emitter.signal(type, ...args),
  findMatchingTag: () => undefined,
  findEnclosingTag: () => undefined,
  keyName: (e: { key: string }) => e.key,
  commands,
}
