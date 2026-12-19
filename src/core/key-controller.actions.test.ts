import { describe, expect, it } from "vitest"
import { createControllerRig } from "../testing/controller-rig"

describe("KeyController host actions", () => {
  it("submits with ZZ, :w, :wq and :x, and Enter in the command line", async () => {
    for (const keys of ["ZZ", ":w<CR>", ":wq<CR>", ":x<CR>"]) {
      const rig = createControllerRig("abc", { guarded: true })
      await rig.press(keys)
      expect(rig.host.commands, keys).toContain("submit")
      expect(rig.host.real, keys).toBe("abc")
    }
  })

  it("browses the history with j and k on an empty prompt, and keeps browsing a recalled entry", async () => {
    const rig = createControllerRig("")
    await rig.press("k")
    expect(rig.host.commands).toEqual(["historyPrev"])
    rig.host.text = "older"
    await rig.press("kj")
    expect(rig.host.commands).toEqual(["historyPrev", "historyPrev", "historyNext"])
    expect(rig.host.real).toBe("older")
  })

  it("moves in the text with j and k once the prompt holds text of its own", async () => {
    const rig = createControllerRig("one\ntwo")
    await rig.press("jx")
    expect(rig.host.commands).toEqual([])
    expect(rig.host.real).toBe("one\nwo")
  })

  it("moves the popover selection with j, k, Ctrl-N and Ctrl-P, and leaves the other keys to the app", async () => {
    const rig = createControllerRig("@")
    rig.host.popoverOpen = true
    await rig.press("jk<C-n><C-p>")
    expect(rig.host.commands).toEqual(["suggestNext", "suggestPrev", "suggestNext", "suggestPrev"])
    await rig.press("<CR><Tab><Down><Up><Esc>")
    expect(rig.passed).toEqual(["Enter", "Tab", "ArrowDown", "ArrowUp", "Escape"])
    expect(rig.host.real).toBe("@")
  })

  it("deletes a backward visual selection made with v and h", async () => {
    const rig = createControllerRig("hello world", { cursor: 10 })
    await rig.press("vhd")
    expect(rig.host.real).toBe("hello wor")
  })

  it("takes a backward native selection (anchor after focus) as a visual selection", async () => {
    const rig = createControllerRig("abcdef", { cursor: 4, guarded: true })
    rig.host.anchor = 6
    await rig.press("d")
    expect(rig.host.real).toBe("abcd")
  })
})
