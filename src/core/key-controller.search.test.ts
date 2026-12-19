import { describe, expect, it } from "vitest"
import { createControllerRig } from "../testing/controller-rig"

const rigFor = (text: string, cursor = 0) => createControllerRig(text, { guarded: true, cursor, decorations: { yankFlash: true } })

const search = (rig: ReturnType<typeof rigFor>) => (rig.decor.shown.ranges ?? []).filter((r) => r.kind === "search").map((r) => [r.start, r.end])

describe("search highlight", () => {
  it("paints the matches of a submitted search and not before", async () => {
    const rig = rigFor("foo bar foo\nfoo")
    await rig.press("l")
    expect(search(rig)).toEqual([])
    await rig.press("/foo<CR>")
    expect(search(rig)).toEqual([[0, 3], [8, 11], [12, 15]])
  })

  it("previews while typing and puts back the earlier state on Esc", async () => {
    const rig = rigFor("foo bar foo")
    await rig.press("/ba")
    expect(search(rig)).toEqual([[4, 6]])
    await rig.press("<Esc>")
    expect(search(rig)).toEqual([])
  })

  it("keeps the earlier search after a cancelled one, and n shows it after :noh", async () => {
    const rig = rigFor("foo bar foo")
    await rig.press("/foo<CR>/ba<Esc>")
    expect(search(rig)).toEqual([[0, 3], [8, 11]])
    await rig.press(":noh<CR>n")
    expect(search(rig)).toEqual([[0, 3], [8, 11]])
  })

  it("hides on :noh, and n brings it back with the same query", async () => {
    const rig = rigFor("foo bar foo")
    await rig.press("/foo<CR>:nohlsearch<CR>")
    expect(search(rig)).toEqual([])
    await rig.press("n")
    expect(search(rig)).toEqual([[0, 3], [8, 11]])
  })

  it("starts with * and ignores n when there is no query", async () => {
    const rig = rigFor("foo bar foo")
    await rig.press("n")
    expect(search(rig)).toEqual([])
    await rig.press("*")
    expect(search(rig)).toEqual([[0, 3], [8, 11]])
  })

  it("does not treat the n of fn as a search", async () => {
    const rig = rigFor("an foo")
    await rig.press("/foo<CR>:noh<CR>fn")
    expect(search(rig)).toEqual([])
  })

  it("keeps the matches when the yank flash ends, and under the flash", async () => {
    const rig = rigFor("foo bar foo")
    await rig.press("/foo<CR>0yw")
    expect(rig.decor.shown.ranges).toEqual([
      { start: 0, end: 3, kind: "search" },
      { start: 8, end: 11, kind: "search" },
      { start: 0, end: 4, kind: "yank" },
    ])
    rig.decor.fire()
    expect(search(rig)).toEqual([[0, 3], [8, 11]])
  })

  it("follows an edit and does not highlight in insert mode", async () => {
    const rig = rigFor("foo bar foo")
    await rig.press("/foo<CR>0x")
    expect(search(rig)).toEqual([[7, 10]])
    await rig.press("i")
    expect(search(rig)).toEqual([])
  })

  it("never loops on a match that is empty", async () => {
    const rig = rigFor("abc")
    await rig.press("/x*<CR>")
    expect(search(rig)).toEqual([])
  })

  it("clears on reset", async () => {
    const rig = rigFor("foo")
    await rig.press("/foo<CR>")
    rig.controller.reset()
    expect(rig.decor.shown).toEqual({})
    await rig.press("l")
    expect(search(rig)).toEqual([])
  })
})
