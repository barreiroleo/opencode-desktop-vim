import { describe, expect, it } from "vitest"
import { createRig } from "../../testing/rig"

async function yank(text: string, keys: string, mode: "normal" | "insert" = "normal") {
  const notes: string[] = []
  const messages: string[] = []
  const rig = createRig(text, { mode, onYank: (note) => notes.push(note), onMessage: (m) => messages.push(m) })
  await rig.press(keys)
  return { notes, messages }
}

describe("yank note", () => {
  it("counts the characters of a charwise yank, and the lines of a linewise one", async () => {
    expect((await yank("hello world", "yw")).notes).toEqual(["6 chars yanked"])
    expect((await yank("hello", "yl")).notes).toEqual(["1 char yanked"])
    expect((await yank("a\nb", "yy")).notes).toEqual(["1 line yanked"])
    expect((await yank("a\nb", "yj")).notes).toEqual(["2 lines yanked"])
  })

  it("leaves the message of a long yank alone, and says nothing without a yank", async () => {
    const long = await yank("a\nb\nc", "yG")
    expect(long.notes).toEqual([])
    expect(long.messages).toEqual(["3 lines yanked"])
    expect((await yank("abc", "x")).notes).toEqual([])
  })

  it("notes a yank made from visual mode, which ends in normal mode", async () => {
    expect((await yank("hello", "vly")).notes).toEqual(["2 chars yanked"])
  })
})
