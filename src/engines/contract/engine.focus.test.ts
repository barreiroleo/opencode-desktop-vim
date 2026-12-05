import { describe, expect } from "vitest"
import { ENGINES, contract } from "../../testing/contract"

describe.each(ENGINES)("%s engine", (engine) => {
  const { it, createRig } = contract(engine)

  describe("focus", () => {
    it("records a first insert that began before any key, so . repeats it", async () => {
      const rig = createRig("", { mode: "insert" })
      rig.engine.focus(rig.host)
      rig.host.type("ab")
      await rig.press("<Esc>")
      await rig.press(".")
      expect(rig.host.real).toBe("aabb")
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
