import { describe, expect, it } from "vitest"
import { createRig } from "../../testing/rig"

describe("engine", () => {

  describe("focus", () => {
    it("records a first insert that began before any key, so . repeats it", async () => {
      const rig = createRig("", { mode: "insert" })
      rig.engine.focus(rig.host)
      rig.host.type("ab")
      await rig.press("<Esc>")
      await rig.press(".")
      expect(rig.host.real).toBe("aabb")
    })

    it("draws the overlay when focusing in insert mode, so the mode attribute is set from the start", () => {
      const rig = createRig("abc", { mode: "insert", cursor: 1 })
      expect(rig.overlay.caretAt).toEqual(["insert", 1])
    })

    it("moves a caret past the end back onto the last character and draws it", async () => {
      const rig = createRig("abc", { mode: "normal", cursor: 3 })
      rig.engine.focus(rig.host)
      expect(rig.host.snapshot().cursor).toBe(2)
      expect(rig.overlay.caretAt).toEqual(["normal", 2])
    })
  })

  describe("reset", () => {
    it("returns to the default mode and forgets pending keys", async () => {
      const rig = createRig("abc", { mode: "normal" })
      await rig.press("2d")
      expect(rig.engine.pending()).toBe(true)
      rig.engine.reset()
      expect(rig.engine.pending()).toBe(false)
      expect(rig.engine.mode()).toBe("normal")
    })
  })
})
