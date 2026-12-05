import { describe, expect, it } from "vitest"
import { createRig } from "../../testing/rig"
import { hasNvim, runNvim } from "../../testing/nvim-reference"

/** Cases where the vim core differs from Neovim and the cmvim engine corrects it. Vimee does not implement them. */
const TEXT = "abcde\nfghij\nklmno\n\npqrst"
const CASES: Array<[string, string]> = [
  // The caret moves to the start of what was yanked.
  [TEXT, "jllyk"],
  [TEXT, "jllyip"],
  [TEXT, "jllyy"],
  [TEXT, "lllybx"],
  [TEXT, "jllVjy"],
  [TEXT, "jll<C-v>jhy"],
  ["a (b c) d", "fcyi("],
  // P leaves the caret on the last pasted character.
  ["foo bar", "wyiwP"],
  [TEXT, "jllyiwP."],
  // Lines deleted through the end of the buffer.
  ["one\ntwo\nthree", "jdjp"],
  ["a\nb\nc", "<Esc>:3d<CR>p"],
  ["one\n\nsix\neight", "jj3dd"],
  ["one\n\nsix\neight", "jjdGp"],
  ["a\nb\nc", "<Esc>:2,3d<CR>"],
  // `}` after an operator is linewise from the start of a line, and `g_` exists.
  ["a\nb\n\nc\nd\n\n\ne", "jd}"],
  ["  a\nb\n\nc", "wd}"],
  ["a\nb\n\nc\nd\n\n\ne", "d2}"],
  ["  abc def  ", "dg_"],
  ["a  \nbc  \n d ", "2g_x"],
  // `a"` takes the white space after the string, or before it when nothing follows.
  ['x "q u" y', 'fqda"'],
  ['x "q u"', 'fqda"'],
  ['x "q u" y', 'fqva"d'],
  // `v$` selects the line break.
  ["abc\ndef\nghi", "v$jd"],
  ["abc\ndef", "v$y$p"],
  ["abc\ndef", "v$<Esc>x"],
  // `?` finds a match the caret is inside of, and wraps to the last match.
  ["foo a foo b foo\nxfoo\nfoo", "6l?foo<CR>x"],
  ["foo a foo b foo\nxfoo\nfoo", "?foo<CR>x"],
  ["foo a foo b foo\nxfoo\nfoo", "$d?foo<CR>"],
  // The caret after :d and :s.
  ["a\nb\n  c", "<Esc>:2d<CR>"],
  ["foo\n  bar foo\nbaz", "<Esc>:1,2s/foo/x/<CR>"],
  ["foo\nfoo", "jl<Esc>:s/zzz/x/<CR>"],
]

describe.skipIf(!hasNvim)("cmvim against Neovim where the core differs", () => {
  it.each(CASES)("%j %s", async (text, keys) => {
    const reference = runNvim(text, keys)
    const rig = createRig(text, { engine: "cmvim" })
    await rig.press(keys)
    const { text: encoded, cursor } = rig.host.snapshot()
    const lines = encoded.slice(0, cursor).split("\n")
    expect(rig.host.real).toBe(reference.text)
    expect({ line: lines.length - 1, col: lines.at(-1)!.length }).toEqual({ line: reference.line, col: reference.col })
  })
})
