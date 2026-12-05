import { describe, expect } from "vitest"
import { type Rig } from "../../testing/rig"
import { ENGINES, contract } from "../../testing/contract"

describe.each(ENGINES)("%s engine", (engine) => {
  const { it, createRig } = contract(engine)

  async function run(text: string, keys: string, options: { cursor?: number; mode?: "normal" | "insert" } = {}) {
    const rig = createRig(text, options)
    await rig.press(keys)
    return rig
  }

  const cursorOf = (rig: Rig) => rig.host.snapshot().cursor

  describe("motions and counts", () => {
    it.each([
      ["one two three", "w", 4],
      ["one two three", "2w", 8],
      ["one two three", "$b", 8],
      ["one two three", "e", 2],
      ["one two three", "2e", 6],
      ["one two three", "$0", 0],
      ["one\ntwo\nthree", "G", 8],
      ["one\ntwo\nthree", "Ggg", 0],
      ["one\ntwo\nthree", "2G", 4],
      ["a,b,c", "f,", 1],
      ["a,b,c", "2f,", 3],
      ["a,b,c", "t,", 0],
      ["abc,d", "t,", 2],
      ["one two", "w$", 6],
    ])("%j %s puts the cursor at %i", async (text, keys, cursor) => {
      expect(cursorOf(await run(text, keys))).toBe(cursor)
    })

    it("remembers the column over short lines for j and k", async () => {
      const rig = await run("abcdef\nab\nabcdef", "4ljj")
      expect(cursorOf(rig)).toBe(14)
      expect(cursorOf(await run("abcdef\nab\nabcdef", "$jj"))).toBe(15)
    })
  })

  describe("operators", () => {
    it.each([
      ["one two three", "dw", "two three"],
      ["one two three", "2dw", "three"],
      ["one two three", "cwX<Esc>", "X two three"],
      ["one two three", "wciwX<Esc>", "one X three"],
      ["one two three", "wdiw", "one  three"],
      ["one\ntwo\nthree", "jdd", "one\nthree"],
      ["one\ntwo\nthree", "2dd", "three"],
      ["abc", "x", "bc"],
      ["abcdef", "3x", "def"],
      ["one two", "D", ""],
      ["one\ntwo", "Gddp", "one\ntwo"],
      ["one two", "ox<Esc>", "one two\nx"],
      ["one two", "A!<Esc>", "one two!"],
    ])("%j %s gives %j", async (text, keys, expected) => {
      expect((await run(text, keys)).host.real).toBe(expected)
    })

    it("applies each key as one host replace and one cursor move", async () => {
      const rig = createRig("one two three")
      await rig.press("w")
      expect(rig.host.replaces).toHaveLength(0)
      await rig.press("dw")
      expect(rig.host.replaces).toHaveLength(1)
      expect(rig.host.real).toBe("one three")
    })

    it("moves multi-line deletes through one replace", async () => {
      const rig = await run("one\ntwo\nthree\nfour", "jdj")
      expect(rig.host.real).toBe("one\nfour")
      expect(rig.host.replaces).toHaveLength(1)
    })
  })

  describe("dot repeat", () => {
    it.each([
      ["one two three", "dw.", "three"],
      ["one two three four", "2dw.", ""],
      ["a b c d", "x.", "b c d"],
      ["one two three", "cwX<Esc>w.", "X X three"],
      ["one two three", "ciwX<Esc>ww.", "X two X"],
      ["abc", "iX<Esc>w.", "XabXc"],
      ["one\ntwo", "ox<Esc>.", "one\nx\nx\ntwo"],
      ["one two", "A!<Esc>.", "one two!!"],
    ])("%j %s gives %j", async (text, keys, expected) => {
      const rig = await run(text, keys)
      expect(rig.host.real).toBe(expected)
    })

    it("repeats a change that ended with typing as one host replace", async () => {
      const rig = createRig("one two three")
      await rig.press("cwX<Esc>w")
      const before = rig.host.replaces.length
      await rig.press(".")
      expect(rig.host.replaces.length - before).toBe(1)
    })
  })

  describe("undo and redo", () => {
    it("delegates to the host, with counts", async () => {
      const rig = await run("one two three", "dwdwdw")
      expect(rig.host.real).toBe("")
      await rig.press("2u")
      expect(rig.host.real).toBe("two three")
      await rig.press("<C-r>")
      expect(rig.host.real).toBe("three")
    })

    it("keeps the cursor on a character after undo", async () => {
      const rig = await run("ab", "A!<Esc>u")
      expect(rig.host.real).toBe("ab")
      expect(cursorOf(rig)).toBeLessThan(2)
    })
  })

  describe("visual modes", () => {
    it("deletes and yanks a charwise selection", async () => {
      expect((await run("abcdef", "vlld")).host.real).toBe("def")
      const rig = await run("abcdef", "vlly$p")
      expect(rig.host.real).toBe("abcdefabc")
    })

    it("deletes whole lines in visual-line mode", async () => {
      expect((await run("one\ntwo\nthree", "Vjd")).host.real).toBe("three")
      expect((await run("one\ntwo\nthree", "jVd")).host.real).toBe("one\nthree")
    })

    it("renders the selection in the overlay and keeps the host selection collapsed", async () => {
      const rig = await run("abcdef", "vl")
      expect(rig.engine.mode()).toBe("visual")
      expect(rig.overlay.highlights).toEqual([["visual", 0, 2]])
      expect(rig.overlay.caretAt).toEqual(["visual", 1])
      await rig.press("<Esc>")
      expect(rig.engine.mode()).toBe("normal")
      expect(rig.overlay.highlights).toEqual([])
    })

    it("highlights whole lines in visual-line mode", async () => {
      const rig = await run("one\ntwo\nthree", "Vj")
      expect(rig.overlay.highlights).toEqual([["visual", 0, 8]])
    })
  })

  describe("text objects", () => {
    it.each([
      ["say \"hello world\" now", "fwdiq", 'say "" now'],
      ["say \"hello world\" now", "fwdaq", "say  now"],
      ["say 'a b' now", "fbciqX<Esc>", "say 'X' now"],
      ["one\ntwo\n\nthree", "dip", "\nthree"],
      ["one\ntwo\n\nthree", "dap", "three"],
      ["one\ntwo\n\nthree", "yipGp", "one\ntwo\n\nthree\none\ntwo"],
      ["call(a, b) end", "f,dib", "call() end"],
      ["call(a, b) end", "f,dab", "call end"],
      ["x {a b} y", "fadiB", "x {} y"],
      ["x {a b} y", "fadaB", "x  y"],
      ["x {a b} y", "fayiB$p", "x {a b} ya b"],
    ])("%j %s gives %j", async (text, keys, expected) => {
      expect((await run(text, keys)).host.real).toBe(expected)
    })

    it("selects a text object in visual mode", async () => {
      const rig = await run("say \"hi there\" ok", "fhviqd")
      expect(rig.host.real).toBe('say "" ok')
    })
  })

  describe("multi-line prompts and graphemes", () => {
    it("edits across lines", async () => {
      const rig = await run("one\ntwo\nthree", "jwcwX<Esc>")
      expect(rig.host.real).toBe("one\ntwo\nX")
    })

    it("treats a grapheme cluster as one column", async () => {
      const rig = await run("👩‍💻abc", "lx")
      expect(rig.host.real).toBe("👩‍💻bc")
      expect(cursorOf(rig)).toBe(1)
    })
  })
})
