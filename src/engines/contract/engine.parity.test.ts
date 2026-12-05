import { describe, expect } from "vitest"
import { hasNvim, runNvim } from "../../testing/nvim-reference"
import {  } from "../../testing/rig"
import { ENGINES, contract } from "../../testing/contract"

describe.each(ENGINES)("%s engine", (engine) => {
  const { it, createRig } = contract(engine)

  // Sequences are ASCII so one Neovim byte column is one unit.
  // The host decides where the cursor lands after undo, so those cases compare text only.
  const CASES: Array<[string, string]> = [
    ["one two three", "dw"],
    ["one two three", "2dw"],
    ["one two three", "3w"],
    ["one two three", "wwb"],
    ["one two three", "e"],
    ["one two three", "2e"],
    ["one two three", "$"],
    ["one two three", "$0"],
    ["abcdef", "dl"],
    ["abcdef", "2dl"],
    ["abcdef", "yl$p"],
    ["abcdef", "lD"],
    ["one two", "cwX<Esc>"],
    ["one two", "ciwX<Esc>w."],
    ["one two three", "cwX<Esc>w."],
    ["one two three four", "cwX<Esc>w2."],
    ["one two three four", "2dw."],
    ["hello", "AX<Esc>u"],
    ["hello", "AX<Esc>u<C-r>"],
    ["one\ntwo", "jddu"],
    ["one\ntwo\nthree", "jjddkdd2u"],
    ["one\ntwo", "jccX<Esc>"],
    ["one", "ccX<Esc>"],
    ["one\ntwo", "ddp"],
    ["one\ntwo", "yyjp"],
    ["one\ntwo", "yyjP"],
    ["abc def", "xylu"],
    ["fooAbc", "fA"],
    ["fooAbc", "rA"],
    ["a,b,c", "f,;"],
    ["abcdef", "vllx"],
    ["one\ntwo\nthree", "Vjd"],
    ["one\ntwo\nthree", "Vjy$p"],
    ["abc", "iX<Esc>w.u"],
    ["one", "dw"],
    ["one two", "2w"],
    ["one\ntwo", "dw"],
    ["one\n  two", "dw"],
    ["one two", "dwu"],
    ["one\ntwo\n\nthree", "dap"],
    ["one\ntwo\n\nthree", "yipGp"],
    ["call(a, b) end", "f,dib"],
    ["call(a, b) end", "f,dab"],
    ["call(a, b) end", "f,yibP"],
    ["x {a b} y", "fadiB"],
    ["x {a b} y", "fadaB"],
    ["one\ntwo\nthree", "jjgg"],
    ["one\ntwo\nthree", "G"],
    ["one\ntwo\nthree", "2G"],
    ["one\ntwo\nthree", "jdd"],
    ["one\ntwo\nthree", "dj"],
    ["one\ntwo\nthree", "Gdk"],
    ["one\ntwo\nthree", "jdjp"],
    ["one\n  two\nthree", "jjVkd"],
    ["one\ntwo\nthree", "d2j"],
    ["one\ntwo\nthree", "2dd"],
    ["abcdef\nab\nabcdef", "$jj"],
    ["abcdef\nab\nabcdef", "4ljj"],
    ["abcdef\nab\nabcdef", "4ljjk"],
    ["one two", "xp"],
    ["one two", "Xp"],
    ["one two", "~"],
    ["one two", "ox<Esc>"],
    ["one two", "Ox<Esc>"],
    ["one two", "Ix<Esc>"],
    ["one two", "3x"],
    ["one two", "dd"],
    ["one two\nthree", "ddp"],
    ["a b c d", "dwdw."],
    ["one two three", "dwu<C-r>"],
    ["one two", "vey"],
    ["one two", "vex"],
    ["one two three", "wvey$p"],
    ["one two three", "yw$p"],
    ["abcd\nefgh\nijkl", "<C-v>ljd"],
    ["abcd\nefgh\nijkl", "l<C-v>jld"],
    ["abcd\nefgh\nijkl", "<C-v>jjx"],
    ["abcd\nefgh\nijkl", "<C-v>jIX<Esc>"],
    ["abcd\nefgh\nijkl", "l<C-v>jAX<Esc>"],
    ["abcd\nefgh\nijkl", "<C-v>jcXY<Esc>"],
    ["abcd\nefgh\nijkl", "<C-v>jlcXY<Esc>"],
    ["abcd\nef\nijkl", "lll<C-v>jjAX<Esc>"],
    ["abcd\nef\nijkl", "lll<C-v>jjIX<Esc>"],
    ["abcd\nef\nijkl", "lll<C-v>jjcX<Esc>"],
    ["abcd\nefgh\nijkl", "<C-v>jlIXY<Esc>"],
    ["abcd\nefgh\nijkl", "<C-v>jlokd"],
    ["abcd\nefgh\nijkl", "l<C-v>jlOd"],
  ]

  const usesUndo = (keys: string) => keys.includes("u") || keys.includes("<C-r>")

  describe.skipIf(!hasNvim)("Neovim parity", () => {
    it.each(CASES)("%j %s", async (text, keys) => {
      const reference = runNvim(text, keys)
      const rig = createRig(text)
      await rig.press(keys)
      const { text: encoded, cursor } = rig.host.snapshot()
      const lines = encoded.slice(0, cursor).split("\n")
      expect(rig.host.real).toBe(reference.text)
      if (usesUndo(keys)) return
      expect({ line: lines.length - 1, col: lines.at(-1)!.length }).toEqual({ line: reference.line, col: reference.col })
    })
  })
})
