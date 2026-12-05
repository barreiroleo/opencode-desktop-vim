import { describe, expect, it, vi } from "vitest"
import { FakeHost } from "../testing/fakes"
import { createRig } from "../testing/rig"
import { collapseChange, MAX_UNDO_STEPS } from "./undo-group"

describe("a change that enters insert is one undo step", () => {
  it("undoes ciw plus its typing with one u, and redoes it with one Ctrl-r", async () => {
    const rig = createRig("one two three")
    await rig.press("wciwXY<Esc>")
    expect(rig.host.real).toBe("one XY three")
    await rig.press("u")
    expect(rig.host.real).toBe("one two three")
    await rig.press("<C-r>")
    expect(rig.host.real).toBe("one XY three")
  })

  it("keeps the cursor on the last typed character after Esc", async () => {
    const rig = createRig("one two three")
    await rig.press("wciwXY<Esc>")
    expect(rig.host.snapshot().cursor).toBe(5)
  })

  it("groups o plus its typing", async () => {
    const rig = createRig("one")
    await rig.press("ox<Esc>u")
    expect(rig.host.real).toBe("one")
  })

  it("leaves a plain insert as the one step typing already is", async () => {
    const rig = createRig("abc")
    await rig.press("iXY<Esc>")
    expect(rig.host.replaces).toEqual([])
    await rig.press("u")
    expect(rig.host.real).toBe("abc")
  })

  it("does not change what . repeats", async () => {
    const rig = createRig("one two three")
    await rig.press("cwX<Esc>w.")
    expect(rig.host.real).toBe("X X three")
  })
})

describe("collapseChange", () => {
  it("gives up and restores the text when the origin is out of reach", () => {
    const host = new FakeHost("start")
    host.type("a")
    host.setCursor(0)
    host.type("b")
    const final = host.snapshot()
    expect(collapseChange(host, "unreachable")).toBe(false)
    expect(host.snapshot().text).toBe(final.text)
  })

  it("does not undo past the bound", () => {
    const host = new FakeHost("")
    for (let i = 0; i < MAX_UNDO_STEPS + 5; i++) {
      host.setCursor(host.snapshot().text.length)
      host.type("x")
    }
    const final = host.snapshot().text
    expect(collapseChange(host, "")).toBe(false)
    expect(host.snapshot().text).toBe(final)
  })

  it("leaves text containing a pill alone, since a replace would flatten it to its label", () => {
    const host = new FakeHost("ab")
    const pill = host.codec.pill({}, "@file")
    host.snapshot = () => ({ text: "ab" + pill, cursor: 3 })
    const undo = vi.spyOn(host, "undo")
    expect(collapseChange(host, "ab")).toBe(false)
    expect(undo).not.toHaveBeenCalled()
  })
})
