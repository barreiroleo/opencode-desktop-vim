import { describe, expect, it } from "vitest"
import type { StatusView } from "../../core/status"
import { modeLabel, modeText, modeView } from "./mode-view"

const view = (change: Partial<StatusView> = {}): StatusView => ({ mode: "normal", keys: "", message: "", oneShot: false, commandLine: undefined, ...change })

describe("modeText", () => {
  it("writes the mode like Vim and appends the pending keys", () => {
    expect(modeLabel("visual-block")).toBe("-- VISUAL BLOCK --")
    expect(modeText(view())).toBe("-- NORMAL --")
    expect(modeText(view({ keys: '2"a' }))).toBe('-- NORMAL -- 2"a')
  })

  it("shows insert as suspended during Ctrl-O", () => {
    expect(modeText(view({ oneShot: true, keys: "d" }))).toBe("-- (insert) -- d")
  })
})

describe("modeView tone", () => {
  it("follows the mode, with every visual mode sharing one", () => {
    expect(modeView(view({ mode: "insert" })).tone).toBe("insert")
    expect(modeView(view()).tone).toBe("normal")
    expect(modeView(view({ mode: "visual-line" })).tone).toBe("visual")
    expect(modeView(view({ mode: "visual-block" })).tone).toBe("visual")
  })

  it("is normal while Ctrl-O suspends insert", () => {
    expect(modeView(view({ mode: "insert", oneShot: true })).tone).toBe("normal")
  })

  it("is command while a command line is open", () => {
    expect(modeView(view({ commandLine: { prefix: ":", value: "", cursor: 0 } })).tone).toBe("command")
  })
})
