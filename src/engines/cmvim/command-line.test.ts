import { describe, expect, it } from "vitest"
import { PATHS } from "../../testing/paths"

type Make = (typeof PATHS)[number][1]

async function open(createRig: Make, text: string, keys: string) {
  const messages: string[] = []
  const rig = createRig(text, { onMessage: (message) => messages.push(message) })
  await rig.press(keys)
  return { rig, messages, line: () => rig.engine.commandLine?.() }
}

describe.each(PATHS)("cmvim command line editing through the %s", (_path, createRig) => {
  it("edits at the caret", async () => {
    const { line } = await open(createRig, "foo", ":s/foo<Left><Left>X")
    expect(line()).toEqual({ prefix: ":", value: "s/fXoo", cursor: 4 })
  })

  it("moves with Home and End and deletes with Ctrl-U and Ctrl-W", async () => {
    expect((await open(createRig, "foo", ":ab cd<Home>")).line()?.cursor).toBe(0)
    expect((await open(createRig, "foo", ":ab cd<C-w>")).line()?.value).toBe("ab ")
    expect((await open(createRig, "foo", ":ab cd<C-u>")).line()).toEqual({ prefix: ":", value: "", cursor: 0 })
  })

  it("closes on Backspace when empty, and on Esc or Ctrl-C", async () => {
    expect((await open(createRig, "foo", ":a<BS><BS>")).line()).toBeUndefined()
    expect((await open(createRig, "foo", ":a<Esc>")).line()).toBeUndefined()
    expect((await open(createRig, "foo", "/a<C-c>")).line()).toBeUndefined()
  })

  it("runs the command with Enter and leaves the host untouched by Escape", async () => {
    const { rig } = await open(createRig, "foo foo", ":s/foo/bar<CR>")
    expect(rig.host.real).toBe("bar foo")
    expect(rig.host.commands).toEqual([])
  })

  it("recalls earlier commands per prefix with Up, Down and Ctrl-P/N", async () => {
    const { rig, line } = await open(createRig, "a\nb", ":2d<CR>u/b<CR>:")
    await rig.press("<Up>")
    expect(line()).toEqual({ prefix: ":", value: "2d", cursor: 2 })
    await rig.press("<Down>")
    expect(line()?.value).toBe("")
    await rig.press("<Esc>/<C-p>")
    expect(line()).toEqual({ prefix: "/", value: "b", cursor: 1 })
  })

  it("starts history over when the recalled line is edited", async () => {
    const { rig, line } = await open(createRig, "foo", ":a<CR>:b<CR>:<Up><Up>x")
    expect(line()?.value).toBe("ax")
    await rig.press("<Down>")
    expect(line()?.value).toBe("ax")
  })

  it("echoes a search after it ran, unless it said something itself", async () => {
    expect((await open(createRig, "foo bar", "/bar<CR>")).messages).toEqual(["/bar [1/1]"])
    expect((await open(createRig, "foo bar", "?foo<CR>")).messages).toEqual(["?foo W [1/1]"])
    expect((await open(createRig, "foo bar", "/zzz<CR>")).messages).toHaveLength(1)
    expect((await open(createRig, "foo bar", "/zzz<CR>")).messages[0]).toContain("zzz")
    expect((await open(createRig, "foo bar", ":s/foo/x<CR>")).messages).not.toContain(":s/foo/x")
  })

  it("reports the position and the wrap of searches like Neovim", async () => {
    const text = "a foo b\nfoo c"
    expect((await open(createRig, text, "gg0/foo<CR>")).messages).toEqual(["/foo [1/2]"])
    expect((await open(createRig, text, "gg0/foo<CR>n")).messages).toEqual(["/foo [1/2]", "/foo [2/2]"])
    expect((await open(createRig, text, "gg0/foo<CR>nn")).messages.at(-1)).toBe("/foo W [1/2]")
    expect((await open(createRig, text, "gg0?foo<CR>")).messages).toEqual(["?foo W [2/2]"])
    expect((await open(createRig, text, "gg0/foo<CR>N")).messages.at(-1)).toBe("?foo W [2/2]")
    expect((await open(createRig, text, "gg0/foo<CR>NN")).messages.at(-1)).toBe("?foo [1/2]")
  })

  it("says nothing for n after a search the core cannot echo, or one that missed", async () => {
    expect((await open(createRig, "foo bar foo", "gg0*n")).messages).toEqual([])
    const { messages } = await open(createRig, "foo", "gg0/zzz<CR>n")
    expect(messages.every((m) => m.startsWith("E486"))).toBe(true)
  })

  it("does nothing on Enter with an empty or blank command", async () => {
    for (const keys of [":<CR>", ":  <CR>"]) {
      const { rig, messages, line } = await open(createRig, "foo", keys)
      expect(messages).toEqual([])
      expect(line()).toBeUndefined()
      expect(rig.host.real).toBe("foo")
    }
  })

  it("reports a missed search and a bad command as messages", async () => {
    expect((await open(createRig, "foo", "/zzz<CR>")).messages.join("|")).toContain("zzz")
    expect((await open(createRig, "foo", ":nosuchcmd<CR>")).messages.join("|")).toMatch(/nosuchcmd|Not an editor command/)
  })
})
