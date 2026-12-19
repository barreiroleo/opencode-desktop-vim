import { describe, expect, it } from "vitest"
import { PATHS, type ReadableHost } from "../../testing/paths"
import type { Rig } from "../../testing/rig"

describe.each(PATHS)("engine through the %s", (_path, createRig) => {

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
