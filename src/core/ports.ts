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

/** A native text selection as offsets in encoded units. `head` is the end the user dragged to, so it may precede `anchor`. */
export interface Selection {
  anchor: number
  head: number
}

export interface HostEditor {
  /**
   * The host reverts a change and the text typed after it by undo depth. Engines must not collapse native undo
   * steps themselves, since typed text is never visible to them as steps of their own.
   */
  readonly groupsUndoByDepth?: boolean
  snapshot(): Snapshot
  /** The non-collapsed native selection inside the editor, if there is one. */
  selection(): Selection | undefined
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

/** A command line the engine is running: `:`, `/` or `?`, what was typed after it, and the caret as an offset into it. */
export interface CommandLineView {
  prefix: string
  value: string
  cursor: number
}

export interface VimEngine {
  handleKey(key: Key, host: HostEditor): { consumed: boolean }
  mode(): Mode
  overwriting?(): boolean
  /** An operator, count or register is waiting for more keys. */
  pending(): boolean
  /** The editor gained focus, or the user moved the caret. Re-reads it, redraws, and starts recording a first insert. */
  focus(host: HostEditor): void
  /** What a named register (`a`-`z`) holds, as snapshot text. Engines without registers leave it out. */
  register?(name: string): string | undefined
  /** Takes the user's native selection (a drag, a double click) as a visual selection. Engines without it leave it out. */
  select?(selection: Selection, host: HostEditor): void
  /** What the host should paint as selected while a visual mode is on (charwise and linewise), in encoded units. The head is the caret end. */
  visualSelection?(): Selection | undefined
  /** The spans of a visual block selection, one per line, in encoded units. Empty outside visual block. A native selection cannot hold them. */
  blockSpans?(): readonly Span[]
  /** The spans the last key yanked when it ended in normal mode, in encoded units. Empty after any other key. */
  yankedSpans?(): readonly Span[]
  /** The spans of the matches of the current search while its highlight is on, in encoded units. Bounded, and empty in insert mode. */
  searchSpans?(): readonly Span[]
  /** The command line being typed, if the engine runs one. While it is open the engine gets every key. */
  commandLine?(): CommandLineView | undefined
  /** What stays on screen until the engine ends it, such as `recording @a`. Empty when nothing does. */
  notice?(): string
  /** The editor lost focus. */
  suspend(): void
  /** Forgets all state and returns to the default mode. */
  reset(): void
}
