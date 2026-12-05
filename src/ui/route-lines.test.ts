import { describe, expect, it } from "vitest"
import type { StatusView } from "../core/status"
import { routeLines } from "./route-lines"

const view = (change: Partial<StatusView> = {}): StatusView => ({ mode: "normal", keys: "2d", message: "", oneShot: false, commandLine: undefined, ...change })
const line = { prefix: ":", value: "s", cursor: 1 }

describe("routeLines", () => {
  it("sends the command line and messages to the bar above the composer without the status bar", () => {
    expect(routeLines(view({ commandLine: line }), false)).toEqual({ bar: { kind: "line", before: ":s", at: "", after: "" }, statusBar: undefined })
    expect(routeLines(view({ message: "x" }), false)).toEqual({ bar: { kind: "message", text: "x" }, statusBar: undefined })
    expect(routeLines(view(), false)).toEqual({ bar: undefined, statusBar: undefined })
  })

  it("sends them to the status bar instead when it is on, which shows the mode otherwise", () => {
    expect(routeLines(view({ commandLine: line }), true)).toEqual({ bar: undefined, statusBar: { kind: "line", before: ":s", at: "", after: "" } })
    expect(routeLines(view({ message: "x" }), true)).toEqual({ bar: undefined, statusBar: { kind: "message", text: "x" } })
    expect(routeLines(view(), true)).toEqual({ bar: undefined, statusBar: { kind: "mode", text: "-- NORMAL -- 2d" } })
  })
})
