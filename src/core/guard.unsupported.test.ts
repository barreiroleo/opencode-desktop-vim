import { describe, expect, it } from "vitest"
import { createGuardRig } from "./guard-rig"

async function run(text: string, keys: string, options: { cursor?: number } = {}) {
  const rig = createGuardRig(text, options)
  await rig.press(keys)
  return rig
}

describe("command line keys", () => {
  it.each([":", "/", "?"])("%s swallows everything up to Enter, which never submits", async (start) => {
    const rig = await run("foo bar", `${start}s/foo/bar/<CR>`)
    expect(rig.host.real).toBe("foo bar")
    expect(rig.host.commands).toEqual([])
    expect(rig.engine.mode()).toBe("normal")
    expect(rig.guard.pending()).toBe(false)
    expect(rig.messages).toEqual(["Command line is not supported"])
  })

  it("ends at Esc, which does not reach the app", async () => {
    const rig = await run("foo", ":wq<Esc>")
    expect(rig.passed).toEqual([])
    expect(rig.guard.pending()).toBe(false)
    await rig.press("x")
    expect(rig.host.real).toBe("oo")
  })

  it("exposes the typed line while it is swallowed", async () => {
    const rig = await run("foo", "/ab")
    expect(rig.guard.commandLine()).toEqual({ prefix: "/", value: "ab", cursor: 2 })
    expect(rig.guard.pending()).toBe(true)
    await rig.press("<BS>")
    expect(rig.guard.commandLine()).toEqual({ prefix: "/", value: "a", cursor: 1 })
  })

  it("swallows chords and modifiers too", async () => {
    const rig = await run("foo", ":<C-r>")
    expect(rig.guard.pending()).toBe(true)
    expect(rig.host.snapshot().text).toBe("foo")
  })

  it("drops a pending operator and keeps the text", async () => {
    const rig = await run("foo bar", "d/bar<CR>")
    expect(rig.host.real).toBe("foo bar")
    await rig.press("x")
    expect(rig.host.real).toBe("oo bar")
  })

  it("keeps visual mode", async () => {
    const rig = await run("foo bar", "v:s<CR>")
    expect(rig.engine.mode()).toBe("visual")
  })

  it("treats a searched or found character as an argument, not a command line", async () => {
    const rig = await run("a/b", "f/x")
    expect(rig.host.real).toBe("ab")
    expect(rig.messages).toEqual([])
  })
})

describe("g, z and Z prefixes", () => {
  it("runs gg", async () => {
    const rig = await run("one\ntwo", "Ggg")
    expect(rig.host.snapshot().cursor).toBe(0)
    expect(rig.messages).toEqual([])
  })

  it("drops gU with its motion instead of typing it", async () => {
    const rig = await run("foo bar", "gUiw")
    expect(rig.host.real).toBe("foo bar")
    expect(rig.engine.mode()).toBe("normal")
    expect(rig.messages).toEqual(["Not supported: gU"])
  })

  it.each(["guu", "g~~", "gUU", "g?w", "gu2w", "gUfx", "g~i("])("drops %s as a whole", async (keys) => {
    const rig = await run("foo (bar) xyz", keys)
    expect(rig.host.real).toBe("foo (bar) xyz")
    expect(rig.engine.mode()).toBe("normal")
    expect(rig.messages).toHaveLength(1)
  })

  it("does not swallow a motion after a g command that takes none, in visual mode", async () => {
    const rig = await run("foo bar", "vgUw")
    expect(rig.engine.mode()).toBe("visual")
    expect(rig.messages).toEqual(["Not supported: gU"])
    expect(rig.guard.pending()).toBe(false)
  })

  it("discards only the key after other g prefixes", async () => {
    const rig = await run("foo bar", "gJx")
    expect(rig.host.real).toBe("oo bar")
    expect(rig.messages).toEqual(["Not supported: gJ"])
  })

  it.each(["zo", "zz", "ZZ", "ZQ"])("discards %s", async (keys) => {
    const rig = await run("foo", keys)
    expect(rig.host.real).toBe("foo")
    expect(rig.engine.mode()).toBe("normal")
    expect(rig.messages).toEqual([`Not supported: ${keys}`])
  })

  it("cancels a pending operator", async () => {
    const rig = await run("foo bar", "dzzx")
    expect(rig.host.real).toBe("oo bar")
  })

  it("does not take g as a prefix when it is an argument", async () => {
    const rig = await run("a g b", 'fgx"gyl')
    expect(rig.host.real).toBe("a  b")
    expect(rig.messages).toEqual([])
  })

  it("leaves insert mode alone", async () => {
    const rig = await run("", "ig:/zz")
    expect(rig.host.real).toBe("g:/zz")
  })
})
