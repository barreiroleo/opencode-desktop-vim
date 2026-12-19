import { describe, expect, it, vi } from "vitest"
import { PASS } from "../../core/key-result"
import { createKeyHandler } from "./key-handler"

const composer = {
  Text: () => "abc",
  Selection: () => ({ start: 1, stop: 1 }),
  Pills: () => [],
  UndoDepth: () => 0,
}
const event = { key: "x", text: "x", shift: false, ctrl: false, alt: false, meta: false }

describe("createKeyHandler", () => {
  it("passes without reading anything while disabled", () => {
    const onKey = vi.fn()
    expect(createKeyHandler({ composer, enabled: () => false, onKey, log: vi.fn() })(event)).toBe(false)
    expect(onKey).not.toHaveBeenCalled()
  })

  it("hands the controller the key and the view, and maps its result", () => {
    const onKey = vi.fn(() => ({ consume: true, ops: [{ kind: "replace" as const, start: 1, stop: 2, text: "" }], reveal: true }))
    const handle = createKeyHandler({ composer, enabled: () => true, onKey, log: vi.fn() })
    expect(handle(event)).toEqual({ consume: true, ops: [{ kind: "replace", start: 1, stop: 2, text: "" }], reveal: true })
    expect(onKey.mock.calls[0]).toEqual([
      { key: "x", ctrl: false, alt: false, meta: false, shift: false },
      { text: "abc", selection: { anchor: 1, focus: 1 }, pills: [], undoDepth: 0, popoverOpen: false, composing: false },
    ])
  })

  it("reads the popover and the selection direction from the event", () => {
    const onKey = vi.fn((_key: unknown, _view: unknown) => PASS)
    createKeyHandler({ composer, enabled: () => true, onKey, log: vi.fn() })({ ...event, popoverOpen: true, anchor: 3, focus: 1 })
    expect(onKey.mock.calls[0]![1]).toMatchObject({ popoverOpen: true, selection: { anchor: 3, focus: 1 } })
  })

  it("passes a PASS result", () => {
    expect(createKeyHandler({ composer, enabled: () => true, onKey: () => PASS, log: vi.fn() })(event)).toBe(false)
  })

  it("returns false and logs once when anything throws", () => {
    const log = vi.fn()
    const handle = createKeyHandler({ composer, enabled: () => true, onKey: () => { throw new Error("boom") }, log })
    expect(handle(event)).toBe(false)
    expect(handle(event)).toBe(false)
    expect(log).toHaveBeenCalledTimes(1)
  })
})
