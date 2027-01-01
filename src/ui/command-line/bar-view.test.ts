import { describe, expect, it } from "vitest"
import { barView } from "./bar-view"

const line = (value: string, cursor: number, prefix = ":") => barView({ commandLine: { prefix, value, cursor }, message: "", notice: "" })

describe("barView", () => {
  it("is hidden without a command line or message", () => {
    expect(barView({ commandLine: undefined, message: "", notice: "" })).toBeUndefined()
  })

  it("splits the line around the caret, with the prefix before it", () => {
    expect(line("s/foo/bar", 9)).toEqual({ kind: "line", before: ":s/foo/bar", at: "", after: "" })
    expect(line("s/foo/bar", 2)).toEqual({ kind: "line", before: ":s/", at: "f", after: "oo/bar" })
    expect(line("", 0, "/")).toEqual({ kind: "line", before: "/", at: "", after: "" })
  })

  it("shows a notice under a message", () => {
    const view = { commandLine: undefined, notice: "recording @a" }
    expect(barView({ ...view, message: "" })).toEqual({ kind: "message", text: "recording @a" })
    expect(barView({ ...view, message: "E486" })).toEqual({ kind: "message", text: "E486" })
  })

  it("shows a message when no command line is open, and the command line over a message", () => {
    expect(barView({ commandLine: undefined, message: "Pattern not found: x", notice: "" })).toEqual({ kind: "message", text: "Pattern not found: x" })
    expect(barView({ commandLine: { prefix: ":", value: "", cursor: 0 }, message: "old", notice: "" })?.kind).toBe("line")
  })
})
