import { describe, expect, it } from "vitest"
import { createGuardRig } from "./guard-rig"

async function run(text: string, keys: string) {
  const rig = createGuardRig(text, { engine: "cmvim" })
  await rig.press(keys)
  return rig
}

describe("the guard in front of the cmvim engine", () => {
  it("lets ex commands through", async () => {
    expect((await run("foo foo", ":s/foo/bar/g<CR>")).host.real).toBe("bar bar")
    expect((await run("a\nb\nc", ":2d<CR>")).host.real).toBe("a\nc")
  })

  it("lets searches through", async () => {
    expect((await run("one foo two", "/foo<CR>x")).host.real).toBe("one oo two")
    expect((await run("foo a foo b", "$?foo<CR>x")).host.real).toBe("foo a oo b")
  })

  it("lets g commands through", async () => {
    expect((await run("foo bar", "gUiw")).host.real).toBe("FOO bar")
    expect((await run("foo bar", "gUiww.")).host.real).toBe("FOO BAR")
  })

  it("still drops z commands", async () => {
    const rig = await run("foo", "zzx")
    expect(rig.host.real).toBe("oo")
    expect(rig.messages).toEqual(["Not supported: zz"])
  })

  it("shows the command line and ends it with Esc", async () => {
    const rig = await run("foo", ":s/f")
    expect(rig.lines.at(-1)).toEqual({ prefix: ":", value: "s/f", cursor: 3 })
    expect(rig.keys.at(-1)).toBe("")
    expect(rig.guard.pending()).toBe(true)
    await rig.press("<Esc>")
    expect(rig.lines.at(-1)).toBeUndefined()
    expect(rig.guard.pending()).toBe(false)
    expect(rig.passed).toEqual([])
  })

  it("types every key into the command line, even scroll chords and z", async () => {
    const rig = await run("foo", "/zebra<C-u>fo")
    expect(rig.lines.at(-1)).toEqual({ prefix: "/", value: "fo", cursor: 2 })
    await rig.press("<CR>x")
    expect(rig.host.real).toBe("oo")
  })

  it("does not submit the prompt with the Enter of a command line", async () => {
    const rig = await run("foo", ":s/o/0/<CR>")
    expect(rig.host.commands).toEqual([])
    expect(rig.host.real).toBe("f0o")
  })
})
