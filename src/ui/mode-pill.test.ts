import { describe, expect, it } from "vitest"
import type { StatusView } from "../core/status"
import { modeLabel, pillLabel, pillTone } from "./mode-pill"

const view = (change: Partial<StatusView> = {}): StatusView => ({ mode: "normal", keys: "", message: "", oneShot: false, ...change })

describe("mode pill", () => {
  it("writes the mode like Vim", () => {
    expect(modeLabel("visual-block")).toBe("-- VISUAL BLOCK --")
    expect(pillLabel(view())).toBe("-- NORMAL --")
  })

  it("appends the pending keys", () => {
    expect(pillLabel(view({ keys: '2"a' }))).toBe('-- NORMAL -- 2"a')
  })

  it("shows insert as suspended during Ctrl-O", () => {
    expect(pillLabel(view({ oneShot: true, keys: "d" }))).toBe("-- (insert) -- d")
  })

  it("replaces the mode with a message, in the danger tone", () => {
    const shown = view({ message: "Not supported: gU", keys: "g" })
    expect(pillLabel(shown)).toBe("Not supported: gU")
    expect(pillTone(shown)).toBe("danger")
  })

  it("tones insert as success and the other modes as warning", () => {
    expect(pillTone(view({ mode: "insert" }))).toBe("success")
    expect(pillTone(view({ mode: "visual" }))).toBe("warning")
  })
})
