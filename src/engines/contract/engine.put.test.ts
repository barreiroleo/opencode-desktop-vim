import { describe, expect } from "vitest"
import { parseKeys } from "../../testing/fakes"
import type { Rig } from "../../testing/rig"
import { ENGINES, contract } from "../../testing/contract"

describe.each(ENGINES)("%s engine", (engine) => {
  const { it, createRig } = contract(engine)

  async function run(text: string, keys: string, options: { cursor?: number; mode?: "normal" | "insert" } = {}) {
    const rig = createRig(text, options)
    await rig.press(keys)
    return rig
  }

  const cursorOf = (rig: Rig) => rig.host.snapshot().cursor

  describe("registers and put", () => {
    it("yanks to the clipboard and puts it back", async () => {
      const rig = await run("one\ntwo", "yyjp")
      expect(rig.clipboard.writes).toEqual(["one\n"])
      expect(rig.host.real).toBe("one\ntwo\none")
      expect(await run("abc", "ylP").then((r) => r.host.real)).toBe("aabc")
    })

    it("writes deletes to the clipboard too", async () => {
      const rig = await run("one two", "dw")
      expect(rig.clipboard.writes).toEqual(["one "])
    })

    it("puts what the clipboard holds now, normalized", async () => {
      const rig = createRig("ab")
      rig.clipboard.value = "x\r\ny\0"
      await rig.press("p")
      expect(rig.host.real).toBe("ax\nyb")
    })

    it("uses the last yanked text when the clipboard cannot be read", async () => {
      const rig = createRig("ab")
      await rig.press("yl")
      rig.clipboard.failRead = true
      await rig.press("$p")
      expect(rig.host.real).toBe("aba")
    })

    it("keeps named registers out of the clipboard", async () => {
      const rig = await run("one two", '"ayiww"ap')
      expect(rig.clipboard.writes).toEqual([])
      expect(rig.host.real).toBe("one tonewo")
    })

    it("decodes yanked graphemes before they reach the clipboard", async () => {
      const rig = await run("👩‍💻abc", "x")
      expect(rig.clipboard.writes).toEqual(["👩‍💻"])
      expect(rig.host.real).toBe("abc")
      rig.clipboard.value = "👍x"
      await rig.press("p")
      expect(rig.host.real).toBe("a👍xbc")
      expect(cursorOf(rig)).toBe(2)
    })

    it("queues keys behind a pending read and replays them in order", async () => {
      const rig = createRig("ab")
      rig.clipboard.value = "X"
      const release = rig.clipboard.hold()
      const pending = rig.press("pp")
      await Promise.resolve()
      expect(rig.host.real).toBe("ab")
      release()
      await pending
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(rig.host.real).toBe("aXXb")
    })

    it("replays queued keys that enter insert mode", async () => {
      const rig = createRig("ab")
      rig.clipboard.value = "X"
      const release = rig.clipboard.hold()
      const keys = parseKeys("piZ")
      for (const key of keys) rig.engine.handleKey(key, rig.host)
      release()
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(rig.host.real).toBe("aZXb")
      expect(rig.engine.mode()).toBe("insert")
    })

    it("cancels a put, and the keys behind it, when the prompt changed meanwhile", async () => {
      const rig = createRig("ab")
      rig.clipboard.value = "X"
      const release = rig.clipboard.hold()
      rig.engine.handleKey(parseKeys("p")[0]!, rig.host)
      rig.engine.handleKey(parseKeys("x")[0]!, rig.host)
      rig.host.type("!")
      release()
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(rig.host.real).toBe("!ab")
    })
  })
})
