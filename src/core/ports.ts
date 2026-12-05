export type Mode = "normal" | "insert" | "visual" | "visual-line" | "visual-block"

/** Units [from, to) of the encoded text. */
export type Span = readonly [from: number, to: number]

export interface Key {
  key: string
  ctrl: boolean
  alt: boolean
  meta: boolean
  shift: boolean
}

export type HostCommand = "submit" | "history.previous" | "history.next" | "suggestion.next" | "suggestion.previous"

/** Text encoded so every grapheme and every mention pill is exactly one unit. */
export interface Snapshot {
  text: string
  cursor: number
}

export interface HostEditor {
  snapshot(): Snapshot
  /** Offsets in encoded units. Must be one native undo step. */
  replace(from: number, to: number, text: string): void
  setCursor(offset: number): void
  /** Inserts a line break at the caret exactly like the app's Shift+Enter, as one native undo step. */
  lineBreak(): void
  undo(): boolean
  redo(): boolean
  dispatch(cmd: HostCommand): void
  status(): { composing: boolean; popoverOpen: boolean }
  /** How many lines of text the editor shows at once, at least 1. */
  visibleLines(): number
  /** Real text to snapshot units, with the editor's own codec. Needed to paste clipboard text. */
  encode(text: string): string
  /** Snapshot units back to real text (pills become their label). Needed to copy yanked text. */
  decode(text: string): string
}

export interface Clipboard {
  read(): Promise<string>
  write(text: string): Promise<void>
}

export interface Overlay {
  caret(mode: Mode, offset: number): void
  /** One highlight per kind. A block selection has one span per line. */
  highlight(kind: "visual" | "yank", spans: readonly Span[]): void
  clear(): void
}

export interface VimEngine {
  handleKey(key: Key, host: HostEditor): { consumed: boolean }
  mode(): Mode
  /** An operator, count or register is waiting for more keys. */
  pending(): boolean
  /** The editor gained focus, or the user moved the caret. Re-reads it, redraws, and starts recording a first insert. */
  focus(host: HostEditor): void
  /** What a named register (`a`-`z`) holds, as snapshot text. Engines without registers leave it out. */
  register?(name: string): string | undefined
  /** The editor lost focus. */
  suspend(): void
  /** Forgets all state and returns to the default mode. */
  reset(): void
}
