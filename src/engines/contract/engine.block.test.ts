import { describe, expect } from "vitest"
import {  } from "../../testing/rig"
import { ENGINES, contract } from "../../testing/contract"

describe.each(ENGINES)("%s engine", (engine) => {
  const { it, createRig } = contract(engine)

  const TEXT = "abcd\nefgh\nijkl"

  async function run(text: string, keys: string, cursor = 0) {
    const rig = createRig(text, { cursor })
    await rig.press(keys)
    return rig
  }

  describe("visual block selection", () => {
    it("enters from normal, visual and visual-line, and leaves with Ctrl-V, v or Esc", async () => {
      expect((await run(TEXT, "<C-v>")).engine.mode()).toBe("visual-block")
      expect((await run(TEXT, "v<C-v>")).engine.mode()).toBe("visual-block")
      expect((await run(TEXT, "V<C-v>")).engine.mode()).toBe("visual-block")
      expect((await run(TEXT, "<C-v><C-v>")).engine.mode()).toBe("normal")
      expect((await run(TEXT, "<C-v>v")).engine.mode()).toBe("visual")
      const rig = await run(TEXT, "<C-v><Esc>")
      expect(rig.engine.mode()).toBe("normal")
      expect(rig.passed).toEqual([])
    })

    it("does not paste: Ctrl-V only changes the mode", async () => {
      const rig = createRig("abc")
      rig.clipboard.value = "X"
      await rig.press("<C-v>")
      expect(rig.host.real).toBe("abc")
    })

    it("highlights one span per line and keeps the caret on the cursor", async () => {
      const rig = await run(TEXT, "<C-v>lj")
      expect(rig.overlay.highlights).toEqual([
        ["visual", 0, 2],
        ["visual", 5, 7],
      ])
      expect(rig.overlay.caretAt).toEqual(["visual-block", 6])
    })

    it("clips the highlight to short lines", async () => {
      const rig = await run("abcd\nef\nijkl", "lll<C-v>jj")
      expect(rig.overlay.highlights).toEqual([["visual", 3, 4], ["visual", 11, 12]])
    })
  })

  describe("visual block operators", () => {
    it.each([
      ["<C-v>ljd", "cd\ngh\nijkl"],
      ["<C-v>jx", "bcd\nfgh\nijkl"],
      ["l<C-v>jld", "ad\neh\nijkl"],
      ["<C-v>jjlod", "cd\ngh\nkl"],
      ["l<C-v>ljOd", "ad\neh\nijkl"],
      ["<C-v>jIX<Esc>", "Xabcd\nXefgh\nijkl"],
      ["<C-v>jAX<Esc>", "aXbcd\neXfgh\nijkl"],
      ["<C-v>jcX<Esc>", "Xbcd\nXfgh\nijkl"],
      ["<C-v>jlcXY<Esc>", "XYcd\nXYgh\nijkl"],
    ])("%s", async (keys, expected) => {
      expect((await run(TEXT, keys)).host.real).toBe(expected)
    })

    it("skips short lines for I and pads them for A", async () => {
      expect((await run("abcd\nef\nijkl", "llloIX<Esc>".replace("o", "<C-v>jj"))).host.real).toBe("abcXd\nef\nijkXl")
      expect((await run("abcd\nef\nijkl", "lll<C-v>jjAX<Esc>")).host.real).toBe("abcdX\nef  X\nijklX")
    })

    it("yanks to the clipboard, flashes the block and returns to normal", async () => {
      const rig = await run(TEXT, "<C-v>ljy")
      expect(rig.engine.mode()).toBe("normal")
      expect(rig.clipboard.writes).toEqual(["ab\nef"])
      expect(rig.overlay.highlights).toEqual([
        ["yank", 0, 2],
        ["yank", 5, 7],
      ])
      expect(rig.host.real).toBe(TEXT)
    })

    it("undoes a block insert with its typed text in one step", async () => {
      const rig = await run(TEXT, "<C-v>jIXY<Esc>u")
      expect(rig.host.real).toBe(TEXT)
    })

    it("leaves the cursor on the first line where the insert began", async () => {
      const rig = await run(TEXT, "l<C-v>jAX<Esc>")
      expect(rig.host.snapshot().cursor).toBe(1)
    })

    it("does not repeat an insert that holds a line break", async () => {
      const rig = await run(TEXT, "<C-v>jIX<C-j>Y<Esc>")
      expect(rig.host.real).toBe("X\nYabcd\nefgh\nijkl")
    })

    it("keeps paste on p", async () => {
      const rig = createRig("abc")
      rig.clipboard.value = "X"
      await rig.press("p")
      expect(rig.host.real).toBe("aXbc")
    })
  })
})
