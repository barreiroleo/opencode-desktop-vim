import { describe, expect, it } from "vitest"
import { createRig } from "../../testing/rig"

async function open(text: string, keys: string) {
  const messages: string[] = []
  const rig = createRig(text, { engine: "cmvim", onMessage: (message) => messages.push(message) })
  await rig.press(keys)
  return { rig, messages, line: () => rig.engine.commandLine?.() }
}

describe("cmvim command line editing", () => {
  it("edits at the caret", async () => {
    const { line } = await open("foo", ":s/foo<Left><Left>X")
    expect(line()).toEqual({ prefix: ":", value: "s/fXoo", cursor: 4 })
  })

  it("moves with Home and End and deletes with Ctrl-U and Ctrl-W", async () => {
    expect((await open("foo", ":ab cd<Home>")).line()?.cursor).toBe(0)
    expect((await open("foo", ":ab cd<C-w>")).line()?.value).toBe("ab ")
    expect((await open("foo", ":ab cd<C-u>")).line()).toEqual({ prefix: ":", value: "", cursor: 0 })
  })

  it("closes on Backspace when empty, and on Esc or Ctrl-C", async () => {
    expect((await open("foo", ":a<BS><BS>")).line()).toBeUndefined()
    expect((await open("foo", ":a<Esc>")).line()).toBeUndefined()
    expect((await open("foo", "/a<C-c>")).line()).toBeUndefined()
  })

  it("runs the command with Enter and leaves the host untouched by Escape", async () => {
    const { rig } = await open("foo foo", ":s/foo/bar<CR>")
    expect(rig.host.real).toBe("bar foo")
    expect(rig.host.commands).toEqual([])
  })

  it("recalls earlier commands per prefix with Up, Down and Ctrl-P/N", async () => {
    const { rig, line } = await open("a\nb", ":2d<CR>u/b<CR>:")
    await rig.press("<Up>")
    expect(line()).toEqual({ prefix: ":", value: "2d", cursor: 2 })
    await rig.press("<Down>")
    expect(line()?.value).toBe("")
    await rig.press("<Esc>/<C-p>")
    expect(line()).toEqual({ prefix: "/", value: "b", cursor: 1 })
  })

  it("reports a missed search and a bad command as messages", async () => {
    expect((await open("foo", "/zzz<CR>")).messages.join("|")).toContain("zzz")
    expect((await open("foo", ":nosuchcmd<CR>")).messages.join("|")).toMatch(/nosuchcmd|Not an editor command/)
  })
})
