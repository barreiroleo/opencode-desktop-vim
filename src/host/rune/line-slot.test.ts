import { describe, expect, it } from "vitest"
import { readConfig } from "../../config"
import type { StatusView } from "../../core/status"
import { registerLineSlots } from "./line-slot"

const IDLE: StatusView = { mode: "normal", keys: "", message: "", notice: "", oneShot: false, commandLine: undefined }
const ui = {
  text: (text: string, ...props: any[]) => ({ text, props }),
  row: (...args: any[]) => ({ row: args.at(-1) }),
  box: (...args: any[]) => ({ box: args.at(-1) }),
}

function setup(options: object = {}) {
  const slots: any[] = []
  const ctx = { AddSlot: (s: unknown) => slots.push(s) } as any
  const state = { view: IDLE, enabled: true }
  registerLineSlots(ctx, { changed: { Version: () => 0 } as any, enabled: () => state.enabled, view: () => state.view, config: readConfig({ vim: options }), ui })
  const v = { Memo: (_id: string, _key: string, build: () => unknown) => build() }
  return { slots, state, render: (i = 0) => slots[i].render(v) }
}

describe("line slots", () => {
  it("shows the command line above the composer only while there is something to say", () => {
    const { slots, state, render } = setup()
    expect(slots.map((s) => [s.id, s.at])).toEqual([["cmdline", "composer.before"]])
    expect(render()).toBeNull()
    state.view = { ...IDLE, commandLine: { prefix: ":", value: "s/fo", cursor: 4 } }
    const [before, caret, after] = render().row
    expect([before.text, caret.box[0].text, after.text]).toEqual([":s/fo", "\u00a0", ""])
    state.view = { ...IDLE, message: "Pattern not found: x" }
    expect(render().row[0].text).toBe("Pattern not found: x")
    state.enabled = false
    expect(render()).toBeNull()
  })

  it("moves the command line and the messages to the window bottom with statusBar, which also shows the mode", () => {
    const { slots, state, render } = setup({ statusBar: true })
    expect(slots.map((s) => [s.id, s.at])).toEqual([["statusbar", "window.bottom"]])
    expect(render().row[0].text).toBe("-- NORMAL --")
    state.view = { ...IDLE, keys: "d" }
    expect(render().row[0].text).toBe("-- NORMAL -- d")
    state.view = { ...IDLE, commandLine: { prefix: "/", value: "ab", cursor: 1 } }
    const [before, caret, after] = render().row
    expect([before.text, caret.box[0].text, after.text]).toEqual(["/a", "b", ""])
  })
})
