import { describe, expect, it } from "vitest"
import { hasNvim, runNvim } from "../../testing/nvim-reference"
import { createControllerRig } from "../../testing/controller-rig"
import { createRig } from "../../testing/rig"

/**
 * Every case runs in headless Neovim and in the engine, and both must agree on text and caret.
 * Cases cover our code (CM5 shim, text encoding, corrections in engines/cmvim), not the vim core alone.
 * Sequences are ASCII so one Neovim byte column is one unit.
 * The host decides where the caret lands after undo, so those cases compare text only.
 */
type Case = [text: string, keys: string]

const TEXT = "abcde\nfghij\nklmno\n\npqrst"
const BLOCK = "abcd\nefgh\nijkl"
const COLUMNS = "abcdef\nab\nabcdef"

const CASES: Record<string, Case[]> = {
  "yank leaves the caret at the start": [
    [TEXT, "jllyk"],
    [TEXT, "jllyip"],
    [TEXT, "jllyy"],
    [TEXT, "lllybx"],
    [TEXT, "jllVjy"],
    [TEXT, "jll<C-v>jhy"],
    ["a (b c) d", "fcyi("],
    ["foo bar", "wyw$x"],
    ["foo bar", "wy$x"],
    ["a\nb\n\nc", "jyip"],
  ],
  "put": [
    ["foo bar", "wyiwP"],
    [TEXT, "jllyiwP."],
    ["abcdef", "yl$p"],
    ["one\ntwo", "yyjp"],
    ["one\ntwo", "yyjP"],
    ["one two three", "yw$p"],
    ["one two three", "wvey$p"],
    ["call(a, b) end", "f,yibP"],
    ["a", "yl3p"],
    ["foo bar", '"ayiww"ap'],
    ["foo bar", '"ayiww"Ayiw$"ap'],
    ["one\ntwo\n\nthree", "yipGp"],
    ["one\ntwo\nthree", "Vjy$p"],
    ["abc\ndef", "v$y$p"],
    ["one two", "xp"],
    ["one\ntwo", "ddp"],
    ["one two\nthree", "ddp"],
  ],
  "delete through the end of the buffer": [
    ["one\ntwo\nthree", "jdjp"],
    ["one\ntwo\nthree", "jdd"],
    ["one\ntwo\nthree", "dj"],
    ["one\ntwo\nthree", "Gdk"],
    ["one\ntwo\nthree", "d2j"],
    ["one\ntwo\nthree", "2dd"],
    ["one\n  two\nthree", "jjVkd"],
    ["one\n\nsix\neight", "jj3dd"],
    ["one\n\nsix\neight", "jjdGp"],
    ["a\nb\nc", "<Esc>:3d<CR>p"],
    ["a\nb\nc", "<Esc>:2,3d<CR>"],
    ["one\ntwo\n\nthree", "dap"],
  ],
  "paragraph and line-end motions after an operator": [
    ["a\nb\n\nc\nd\n\n\ne", "jd}"],
    ["a\nb\n\nc", "d}"],
    ["  a\nb\n\nc", "wd}"],
    ["a\nb\n\nc\nd\n\n\ne", "d2}"],
    ["  abc def  ", "dg_"],
    ["  abc def  ", "g_x"],
    ["a  \nbc  \n d ", "2g_x"],
    ["  abc def", "$^x"],
  ],
  "quote objects": [
    ['x "q u" y', 'fqda"'],
    ['x "q u"', 'fqda"'],
    ['x "q u" y', 'fqva"d'],
    ['x "q u" y', 'fqca"Z<Esc>'],
    ["f(a, b) x", "fbci(Z<Esc>"],
    ["(a) (b)", "ci(X<Esc>f(."],
  ],
  "visual": [
    ["abcdef", "vllx"],
    ["one two", "vey"],
    ["one two", "vex"],
    ["one\ntwo\nthree", "Vjd"],
    ["abc\ndef\nghi", "v$jd"],
    ["abc\ndef", "v$<Esc>x"],
    ["abc\ndef", "v$d"],
    ["foo bar baz", "viw<Esc>wgvd"],
    ["foo bar baz", "wvlohd"],
    ["a\nb\nc", "VjjIX<Esc>"],
    ["a\nb\nc", "VjjAX<Esc>"],
    ["abc def", "vlIX<Esc>"],
  ],
  "visual block": [
    [BLOCK, "<C-v>ljd"],
    [BLOCK, "l<C-v>jld"],
    [BLOCK, "<C-v>jjx"],
    [BLOCK, "<C-v>jIX<Esc>"],
    [BLOCK, "l<C-v>jAX<Esc>"],
    [BLOCK, "<C-v>jcXY<Esc>"],
    [BLOCK, "<C-v>jlcXY<Esc>"],
    [BLOCK, "<C-v>jlIXY<Esc>"],
    [BLOCK, "<C-v>jlokd"],
    [BLOCK, "l<C-v>jlOd"],
    ["abcd\nef\nijkl", "lll<C-v>jjAX<Esc>"],
    ["abcd\nef\nijkl", "lll<C-v>jjIX<Esc>"],
    ["abcd\nef\nijkl", "lll<C-v>jjcX<Esc>"],
    ["abc\ndef\nghi", "<C-v>jlcX<Esc>"],
  ],
  "search": [
    ["foo a foo b foo\nxfoo\nfoo", "6l?foo<CR>x"],
    ["foo a foo b foo\nxfoo\nfoo", "?foo<CR>x"],
    ["foo a foo b foo\nxfoo\nfoo", "$d?foo<CR>"],
    ["foo\nbar\nfoo", "/foo<CR>x"],
    ["foo a foo b foo", "/foo<CR>nNx"],
    ["foo bar foo baz foo", "*n"],
    ["a b c", "d/c<CR>"],
  ],
  "ex commands": [
    ["a\nb\n  c", "<Esc>:2d<CR>"],
    ["foo\n  bar foo\nbaz", "<Esc>:1,2s/foo/x/<CR>"],
    ["foo\nfoo", "jl<Esc>:s/zzz/x/<CR>"],
    ["foo foo", "<Esc>:s/foo/bar/g<CR>"],
    ["foo\nfoo", "<Esc>:%s/foo/bar/<CR>"],
    ["a\nb\nc", "<Esc>:3<CR>x"],
  ],
  "operators with motions": [
    ["one two three", "dw"],
    ["one two three", "2dw"],
    ["one", "dw"],
    ["one\ntwo", "dw"],
    ["one\n  two", "dw"],
    ["one two", "dwu"],
    ["a b c d", "dwdw."],
    ["abcdef", "dl"],
    ["abc", "$dl"],
    ["one two", "cwX<Esc>"],
    ["a   b", "lcwX<Esc>"],
    ["one\ntwo", "jccX<Esc>"],
    ["one", "ccX<Esc>"],
    ["  abc\ndef", "ccX<Esc>"],
    ["abc def", "wCx<Esc>"],
    ["abc def", "Sx<Esc>"],
    ["abc def", "3sX<Esc>"],
    ["one\n  two\nthree", "J"],
    ["one\ntwo", ">>"],
    ["    one\ntwo", "<<"],
    ["one\ntwo\nthree", ">j"],
  ],
  "insert": [
    ["one two", "ox<Esc>"],
    ["one two", "Ox<Esc>"],
    ["one two", "Ix<Esc>"],
    ["  abc", "oX<Esc>"],
    ["  abc", "gIX<Esc>"],
    ["a\nb", "jOX<Esc>"],
    ["", "Ax<Esc>"],
    ["abc", "A<Esc>x"],
    ["abc", "iX<Esc>x"],
    ["abc", "Ax<C-[>x"],
    ["a", "3ix<Esc>"],
    ["a", "3ox<Esc>"],
    ["a", "3Ax<Esc>"],
    ["abcdef", "Rxy<Esc>"],
    ["abcdef", "3rx"],
    ["abc\ndef", "ix<Esc>jgiy<Esc>"],
    ["x 7 y", "<C-a>"],
    ["x 7 y", "5<C-a>"],
  ],
  "caret column": [
    [COLUMNS, "$jjx"],
    [COLUMNS, "4ljjx"],
    [COLUMNS, "4ljkx"],
    ["abc\nabcdef", "$jx"],
    ["abc", "$lllx"],
  ],
  "marks and macros": [
    ["a\nb\nc\nd", "majjd'a"],
    ["abc def\nx", "wmaj`ax"],
    ["a1\na2\na3", "qaA!<Esc>jq2@a"],
    ["a\nb\nc\nd", "qqxjq@q@@"],
  ],
  "repeat with .": [
    ["one two", "ciwX<Esc>w."],
    ["one two three", "cwX<Esc>w."],
    ["one two three four", "cwX<Esc>w2."],
    ["one two three four", "2dw."],
    ["a b c d e f g", "dw3."],
    ["foo bar baz", "cwX<Esc>w.w."],
    ["1\n2\n3\n4\n5", "dd.."],
    ["abc", "iX<Esc>w.u"],
    ["a b", "ix<Esc>w."],
    ["a\nb", "Ax<Esc>j."],
    ["a\nb", "ox<Esc>."],
    ["a\nb", ">>j."],
    ["a\nb", "yyp."],
    ["abcdefg", "2x."],
    ["abcdef", "rxl."],
    ["abcdef", "~."],
    ["a\nb\nc\nd", "J."],
    ["foo bar", "gUiww."],
  ],
  "undo and redo": [
    ["hello", "AX<Esc>u"],
    ["hello", "AX<Esc>u<C-r>"],
    ["one\ntwo", "jddu"],
    ["one\ntwo\nthree", "jjddkdd2u"],
    ["abc def", "xylu"],
    ["one two three", "dwu<C-r>"],
    ["one two three", "xxxuu"],
    ["one two three", "xxx<Esc>uu<C-r>"],
    ["one two three", "wdwu"],
    ["a\nb\nc\nd", "jddjxu"],
    ["abc", "ofoo<Esc>u"],
    ["abc def", "Atail<Esc>u"],
    ["abc def", "xxU"],
  ],
}

/** Keys the engine does not match Neovim on. They run as `it.fails`, so a fix shows up as a failure to unlist here. */
const KNOWN_FAILURES = new Set([
  // Line undo. The host's native undo keeps no per-line history, and headless Neovim undoes back to the empty buffer it started from.
  "xxU",
  "VjjAX<Esc>",
])

const usesUndo = (keys: string) => keys.includes("u") || keys.includes("<C-r>")

/** The engine straight over a host, and behind the KeyController over a model of the Rune composer. */
const PATHS = [
  ["engine", createRig],
  ["key controller", createControllerRig],
] as const

describe.skipIf(!hasNvim).each(PATHS)("Neovim parity through the %s", (_path, makeRig) => {
  for (const [group, cases] of Object.entries(CASES)) {
    describe(group, () => {
      it.each(cases)("%j %s", async (text, keys) => {
        const run = async () => {
          const reference = runNvim(text, keys)
          const rig = makeRig(text)
          await rig.press(keys)
          const { text: encoded, cursor } = rig.host.snapshot()
          const lines = encoded.slice(0, cursor).split("\n")
          expect(rig.host.real).toBe(reference.text)
          if (usesUndo(keys)) return
          expect({ line: lines.length - 1, col: lines.at(-1)!.length }).toEqual({ line: reference.line, col: reference.col })
        }
        if (KNOWN_FAILURES.has(keys)) await expect(run()).rejects.toThrow()
        else await run()
      })
    })
  }
})
