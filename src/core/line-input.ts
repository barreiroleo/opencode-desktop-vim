import { graphemes } from "../hosts/codec"
import type { Key } from "./ports"

/** What a key did to the line. `empty` is Backspace on an empty line, which Vim answers by closing it. */
export type LineEdit = "edit" | "move" | "empty" | "none"

const isWord = (ch: string) => /\w/.test(ch)
const isSpace = (ch: string) => /\s/.test(ch)

/** Offsets where a grapheme starts, plus the end. The caret only rests on these, so an emoji is never cut in two. */
function boundaries(value: string): number[] {
  const offsets = [0]
  for (const part of graphemes(value)) offsets.push(offsets[offsets.length - 1]! + part.length)
  return offsets
}

const before = (value: string, at: number) => boundaries(value).filter((offset) => offset < at).pop() ?? 0
const after = (value: string, at: number) => boundaries(value).find((offset) => offset > at) ?? value.length

/** Where the word before `cursor` starts, like Ctrl-W: spaces first, then a run of word or of other characters. */
function wordStart(value: string, cursor: number): number {
  const kind = (at: number) => value.slice(before(value, at), at)
  let at = cursor
  while (at > 0 && isSpace(kind(at))) at = before(value, at)
  if (at === 0) return 0
  const word = isWord(kind(at))
  while (at > 0 && !isSpace(kind(at)) && isWord(kind(at)) === word) at = before(value, at)
  return at
}

/** The text and caret of a one-line input, with the editing keys of Vim's command line. */
export class LineInput {
  value = ""
  cursor = 0

  /** Replaces the text and puts the caret at its end, like recalling history. */
  set(value: string) {
    this.value = value
    this.cursor = value.length
  }

  apply(key: Key): LineEdit {
    if (key.alt || key.meta) return "none"
    if (key.ctrl) return this.chord(key.key.toLowerCase())
    if (key.key === "Backspace") return this.backspace()
    if (key.key === "Delete") return this.splice(this.cursor, after(this.value, this.cursor), "")
    if (key.key === "ArrowLeft") return this.moveTo(before(this.value, this.cursor))
    if (key.key === "ArrowRight") return this.moveTo(after(this.value, this.cursor))
    if (key.key === "Home") return this.moveTo(0)
    if (key.key === "End") return this.moveTo(this.value.length)
    return graphemes(key.key).length === 1 ? this.splice(this.cursor, this.cursor, key.key) : "none"
  }

  private chord(name: string): LineEdit {
    if (name === "h") return this.backspace()
    if (name === "u") return this.splice(0, this.cursor, "")
    if (name === "w") return this.splice(wordStart(this.value, this.cursor), this.cursor, "")
    if (name === "b") return this.moveTo(0)
    if (name === "e") return this.moveTo(this.value.length)
    return "none"
  }

  private backspace(): LineEdit {
    if (!this.value) return "empty"
    return this.splice(before(this.value, this.cursor), this.cursor, "")
  }

  private moveTo(offset: number): LineEdit {
    this.cursor = Math.max(0, Math.min(offset, this.value.length))
    return "move"
  }

  private splice(from: number, to: number, text: string): LineEdit {
    if (from < 0 || to > this.value.length || (from === to && !text)) return "none"
    this.value = this.value.slice(0, from) + text + this.value.slice(to)
    this.cursor = from + text.length
    return "edit"
  }
}
