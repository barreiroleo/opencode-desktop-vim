import { describe, expect, it } from "vitest"
import { createRig, type Rig } from "../../testing/rig"

describe("engine", () => {

  async function run(text: string, keys: string, options: { cursor?: number; mode?: "normal" | "insert" } = {}) {
    const rig = createRig(text, options)
    await rig.press(keys)
    return rig
  }

  const cursorOf = (rig: Rig) => rig.host.snapshot().cursor

  describe("operators", () => {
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
    ])("%j %s gives %j", async (text, keys, expected) => {
      expect((await run(text, keys)).host.real).toBe(expected)
    })

    it("selects a text object in visual mode", async () => {
      const rig = await run("say \"hi there\" ok", "fhviqd")
      expect(rig.host.real).toBe('say "" ok')
    })
  })

  describe("multi-line prompts and graphemes", () => {
    it("treats a grapheme cluster as one column", async () => {
      const rig = await run("👩‍💻abc", "lx")
      expect(rig.host.real).toBe("👩‍💻bc")
      expect(cursorOf(rig)).toBe(1)
    })
  })
})
