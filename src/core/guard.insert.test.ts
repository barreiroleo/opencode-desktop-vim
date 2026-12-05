import { describe, expect, it } from "vitest"
import { createGuardRig, type GuardRig } from "./guard-rig"

async function typed(text: string, keys: string, cursor = text.length): Promise<GuardRig> {
  const rig = createGuardRig(text, { mode: "insert", cursor })
  await rig.press(keys)
  return rig
}

describe("deleting chords", () => {
  it("Ctrl-W deletes the word before the cursor and the blanks between", async () => {
    expect((await typed("foo bar  ", "<C-w>")).host.real).toBe("foo ")
    expect((await typed("foo bar", "<C-w>X")).host.real).toBe("foo X")
  })

  it("Ctrl-W stops at punctuation", async () => {
    expect((await typed("a.b(foo", "<C-w>")).host.real).toBe("a.b(")
    expect((await typed("a.b(", "<C-w>")).host.real).toBe("a.b")
  })

  it("Ctrl-W at a line start joins with the previous line", async () => {
    expect((await typed("foo\nbar", "<C-w><C-w>")).host.real).toBe("foo")
    expect((await typed("foo\n", "<C-w>")).host.real).toBe("foo")
  })

  it("Ctrl-U deletes up to the line start", async () => {
    const rig = await typed("one\ntwo three", "<C-u>X")
    expect(rig.host.real).toBe("one\nX")
    expect((await typed("foo bar baz", "<C-u>", 4)).host.real).toBe("bar baz")
  })

  it("Ctrl-H deletes one character back", async () => {
    expect((await typed("foo", "<C-h>X")).host.real).toBe("foX")
  })

  it("does nothing at the start of the prompt", async () => {
    const rig = await typed("foo", "<C-w><C-u><C-h>", 0)
    expect(rig.host.real).toBe("foo")
  })

  it("is undone natively, one step per chord", async () => {
    const rig = await typed("foo bar", "<C-w><C-w>")
    expect(rig.host.real).toBe("")
    rig.host.undo()
    expect(rig.host.real).toBe("foo ")
  })

  it("is consumed so the browser never sees it", async () => {
    const rig = createGuardRig("foo", { mode: "insert", cursor: 3 })
    for (const chord of ["w", "u", "h", "t", "d", "a"]) {
      expect(rig.guard.handleKey({ key: chord, ctrl: true, alt: false, meta: false, shift: false }, rig.host).consumed).toBe(true)
    }
  })
})

describe("indent chords", () => {
  it("Ctrl-T indents the line and keeps the caret on its character", async () => {
    const rig = await typed("a\nfoo", "<C-t>X")
    expect(rig.host.real).toBe("a\n  fooX")
  })

  it("Ctrl-D removes up to two indent columns", async () => {
    expect((await typed("    foo", "<C-d>X")).host.real).toBe("  fooX")
    expect((await typed(" foo", "<C-d>X")).host.real).toBe("fooX")
  })

  it("Ctrl-D without indent does nothing", async () => {
    expect((await typed("foo", "<C-d>X")).host.real).toBe("fooX")
  })

  it("Ctrl-A does nothing", async () => {
    expect((await typed("foo", "<C-a>X")).host.real).toBe("fooX")
  })
})

describe("Ctrl-R", () => {
  it('inserts the clipboard for the unnamed register, and keeps typing after it', async () => {
    const rig = createGuardRig("foo ", { mode: "insert", cursor: 4 })
    rig.clipboard.value = "bar\r\nbaz"
    await rig.press('<C-r>"X')
    expect(rig.host.real).toBe("foo bar\nbazX")
  })

  it("inserts a named register", async () => {
    const rig = createGuardRig("foo bar", { cursor: 0 })
    await rig.press('"ayiwA <C-r>a<Esc>')
    expect(rig.host.real).toBe("foo bar foo")
  })

  it("reports an empty register and does not type its name", async () => {
    const rig = await typed("foo", "<C-r>qX")
    expect(rig.host.real).toBe("fooX")
    expect(rig.messages).toEqual(["Nothing in register q"])
  })

  it("is cancelled by Esc, which stays in insert mode", async () => {
    const rig = await typed("foo", "<C-r><Esc>X")
    expect(rig.host.real).toBe("fooX")
    expect(rig.guard.pending()).toBe(false)
  })
})

describe("Ctrl-O", () => {
  it("runs one normal command and goes back to insert", async () => {
    const rig = await typed("foo bar", "<C-o>0X")
    expect(rig.host.real).toBe("Xfoo bar")
    expect(rig.guard.mode()).toBe("insert")
  })

  it("keeps the caret after the last character when the command did not move it", async () => {
    const rig = await typed("foo", "<C-o>zzX")
    expect(rig.host.real).toBe("fooX")
  })

  it("takes a whole command with operator and motion", async () => {
    const rig = await typed("foo bar baz", "<C-o>dwX", 4)
    expect(rig.host.real).toBe("foo Xbaz")
    expect(rig.guard.mode()).toBe("insert")
  })

  it("puts the caret past the end after $", async () => {
    const rig = await typed("foo bar", "<C-o>0<C-o>$X")
    expect(rig.host.real).toBe("foo barX")
  })

  it("stays out of insert mode when the command enters another mode", async () => {
    const rig = await typed("foo", "<C-o>v")
    expect(rig.guard.mode()).toBe("visual")
  })

  it("Esc cancels the command and Enter does not submit", async () => {
    const rig = await typed("foo", "<C-o><Esc>X")
    expect(rig.host.real).toBe("fooX")
    await rig.press("<C-o><CR>Y")
    expect(rig.host.real).toBe("fooXY")
    expect(rig.host.commands).toEqual([])
  })
})
