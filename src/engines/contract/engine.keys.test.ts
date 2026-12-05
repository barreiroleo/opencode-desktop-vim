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

  describe("escape, enter and submit", () => {
    it("does not consume Esc in normal mode with nothing pending", async () => {
      const rig = await run("abc", "<Esc>")
      expect(rig.passed).toEqual(["Escape"])
    })

    it.each(["2", "d", '"', "df", "di", "f"])("Esc cancels pending %s and is consumed", async (prefix) => {
      const rig = await run("one two", `${prefix}<Esc>`)
      expect(rig.passed).toEqual([])
      await rig.press("x")
      expect(rig.host.real).toBe("ne two")
    })

    it("leaves visual mode without passing Esc on", async () => {
      const rig = await run("abc", "v<Esc>")
      expect(rig.passed).toEqual([])
      expect(rig.engine.mode()).toBe("normal")
    })

    it("leaves insert mode with Esc and Ctrl-[, moving the cursor left", async () => {
      const rig = await run("abc", "A")
      expect(rig.engine.mode()).toBe("insert")
      await rig.press("xy<Esc>")
      expect(rig.engine.mode()).toBe("normal")
      expect(rig.host.real).toBe("abcxy")
      expect(cursorOf(rig)).toBe(4)
      await rig.press("ax<C-[>")
      expect(rig.engine.mode()).toBe("normal")
      expect(rig.host.real).toBe("abcxyx")
    })

    it("lets insert-mode typing and Enter through", async () => {
      const rig = createRig("", { mode: "insert" })
      const typed = rig.engine.handleKey(parseKeys("a")[0]!, rig.host)
      const enter = rig.engine.handleKey(parseKeys("<CR>")[0]!, rig.host)
      expect([typed.consumed, enter.consumed]).toEqual([false, false])
    })

    it("keeps the cursor at the start of a line when leaving insert there", async () => {
      const rig = await run("one\ntwo", "jIx<Esc>")
      expect(cursorOf(rig)).toBe(4)
    })

    it("submits with Enter in normal mode only when nothing is pending", async () => {
      const rig = await run("abc", "<CR>")
      expect(rig.host.commands).toEqual(["submit"])
      const pending = await run("abc", "2<CR>")
      expect(pending.host.commands).toEqual([])
    })

    it("swallows Alt+character outside insert mode without running a command", async () => {
      const rig = createRig("abc")
      const alt = rig.engine.handleKey({ key: "x", ctrl: false, alt: true, meta: false, shift: false }, rig.host)
      expect(alt.consumed).toBe(true)
      expect(rig.host.real).toBe("abc")
    })

    it("lets Alt+character and Alt+arrows reach the app in insert mode", () => {
      const rig = createRig("abc", { mode: "insert" })
      const base = { ctrl: false, alt: true, meta: false, shift: false }
      expect(rig.engine.handleKey({ ...base, key: "x" }, rig.host).consumed).toBe(false)
      rig.engine.reset()
      rig.engine.handleKey({ ...base, key: "Escape", alt: false }, rig.host)
      expect(rig.engine.handleKey({ ...base, key: "ArrowLeft" }, rig.host).consumed).toBe(false)
    })

    it("does not handle ex-line keys as vim keys", async () => {
      const rig = createRig("abc")
      await rig.press(":")
      expect(rig.engine.mode()).toBe("normal")
      expect(rig.host.real).toBe("abc")
    })
  })

  describe("Ctrl-J, Ctrl-N and Ctrl-P", () => {
    it("Ctrl-J inserts a line break at the caret in insert mode and is consumed", async () => {
      const rig = createRig("ab", { mode: "insert" })
      rig.host.setCursor(1)
      await rig.press("<C-j>")
      expect(rig.host.real).toBe("a\nb")
      expect(rig.passed).toEqual([])
      expect(rig.engine.mode()).toBe("insert")
    })

    it("Ctrl-J line break is part of the typed text that Esc closes", async () => {
      const rig = await run("ab", "A")
      await rig.press("x<C-j>y<Esc>")
      expect(rig.host.real).toBe("abx\ny")
      await rig.press("u")
      expect(rig.host.real).toBe("ab")
    })

    it("moves down like j in normal and visual modes", async () => {
      expect(cursorOf(await run("one\ntwo\nthree", "<C-j>"))).toBe(4)
      expect(cursorOf(await run("one\ntwo\nthree", "<C-n><C-n><C-p>"))).toBe(4)
      const visual = await run("one\ntwo", "v<C-j>")
      expect(visual.engine.mode()).toBe("visual")
      expect(cursorOf(visual)).toBe(4)
    })

    it("Ctrl-J does not insert text in normal mode", async () => {
      const rig = await run("one\ntwo", "<C-j>")
      expect(rig.host.real).toBe("one\ntwo")
      expect(rig.passed).toEqual([])
    })
  })

  describe("prompt history", () => {
    it("browses with k and j on an empty prompt", async () => {
      const rig = createRig("")
      rig.host.history = ["first", "second"]
      await rig.press("k")
      expect(rig.host.real).toBe("second")
      await rig.press("k")
      expect(rig.host.real).toBe("first")
      await rig.press("j")
      expect(rig.host.real).toBe("second")
      expect(rig.host.commands).toEqual(["history.previous", "history.previous", "history.next"])
    })

    it("stops browsing once the recalled text was edited", async () => {
      const rig = createRig("")
      rig.host.history = ["one\ntwo"]
      await rig.press("kggxj")
      expect(rig.host.commands).toEqual(["history.previous"])
      expect(cursorOf(rig)).toBe(3)
    })

    it("moves normally in a prompt that holds typed text", async () => {
      const rig = await run("one\ntwo", "j")
      expect(rig.host.commands).toEqual([])
      expect(cursorOf(rig)).toBe(4)
    })
  })

  describe("yank flash and overlay", () => {
    it("flashes the yanked text until the timer fires", async () => {
      const rig = await run("one two", "yw")
      expect(rig.overlay.highlights).toEqual([["yank", 0, 4]])
    })

    it("draws a block caret in normal mode and clears everything on suspend", async () => {
      const rig = await run("abc", "l")
      expect(rig.overlay.caretAt).toEqual(["normal", 1])
      rig.engine.suspend()
      expect(rig.overlay.caretAt).toBeUndefined()
    })
  })

  describe("suspend", () => {
    it("drops pending operators, visual mode and queued keys", async () => {
      const rig = await run("one two", "2d")
      rig.engine.suspend()
      await rig.press("x")
      expect(rig.host.real).toBe("ne two")

      const visual = await run("abc", "v")
      visual.engine.suspend()
      expect(visual.engine.mode()).toBe("normal")
    })

    it("invalidates a read in flight", async () => {
      const rig = createRig("ab")
      rig.clipboard.value = "X"
      const release = rig.clipboard.hold()
      rig.engine.handleKey(parseKeys("p")[0]!, rig.host)
      rig.engine.suspend()
      release()
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(rig.host.real).toBe("ab")
      await rig.press("x")
      expect(rig.host.real).toBe("b")
    })

    it("stays in insert mode", async () => {
      const rig = await run("abc", "i")
      rig.engine.suspend()
      expect(rig.engine.mode()).toBe("insert")
    })
  })
})
