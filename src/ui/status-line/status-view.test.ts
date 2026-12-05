import { describe, expect, it } from "vitest"
import type { StatusView } from "../../core/status"
import { modeLabel, modeText, statusView } from "./status-view"

const view = (change: Partial<StatusView> = {}): StatusView => ({ mode: "normal", keys: "", message: "", oneShot: false, commandLine: undefined, ...change })
const line = (value: string, cursor: number, prefix = ":") => statusView(view({ commandLine: { prefix, value, cursor } }), true)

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

describe("statusView", () => {
  it("shows the mode by default and nothing without the mode indicator", () => {
    expect(statusView(view(), true)).toEqual({ kind: "mode", text: "-- NORMAL --" })
    expect(statusView(view(), false)).toBeUndefined()
  })

  it("splits the command line around the caret, with the prefix before it", () => {
    expect(line("s/foo/bar", 9)).toEqual({ kind: "line", before: ":s/foo/bar", at: "", after: "" })
    expect(line("s/foo/bar", 2)).toEqual({ kind: "line", before: ":s/", at: "f", after: "oo/bar" })
    expect(line("", 0, "/")).toEqual({ kind: "line", before: "/", at: "", after: "" })
  })

  it("lets a message replace the mode, and the command line replace both", () => {
    expect(statusView(view({ message: "Pattern not found: x" }), true)).toEqual({ kind: "message", text: "Pattern not found: x" })
    expect(statusView(view({ message: "old", commandLine: { prefix: ":", value: "", cursor: 0 } }), true)?.kind).toBe("line")
  })

  it("still shows messages and the command line without the mode indicator", () => {
    expect(statusView(view({ message: "x" }), false)?.kind).toBe("message")
    expect(statusView(view({ commandLine: { prefix: ":", value: "", cursor: 0 } }), false)?.kind).toBe("line")
  })
})
