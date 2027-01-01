import { describe, expect, it, vi } from "vitest"
import { PASS } from "../../core/key-result"
import { createKeyHandler } from "./key-handler"

const composer = {
  ReplaceRanges: vi.fn(() => true),
  SetSelection: vi.fn(() => true),
  RevealCaret: vi.fn(),
  SetDecorations: vi.fn(),
  Text: () => "abc",
  Selection: () => ({ start: 1, stop: 1 }),
  Pills: () => [],
  UndoDepth: () => 0,
}
const event = { key: "x", text: "x", shift: false, ctrl: false, alt: false, meta: false, bufferedWrites: true }

describe("createKeyHandler", () => {
  it("returns edits to legacy hosts without applying them twice", () => {
    const legacy = { ...composer, ReplaceRanges: vi.fn(() => true) }
    const result = { consume: true, ops: [{ kind: "undo" as const }] }
    const handle = createKeyHandler({ composer: legacy, enabled: () => true, onKey: () => result, log: vi.fn() })
    expect(handle({ ...event, bufferedWrites: undefined })).toEqual(result)
    expect(legacy.ReplaceRanges).not.toHaveBeenCalled()
  })

  it("queues edits before paint and leaves submission to the host", () => {
    const order: string[] = []
    const host = {
      ...composer,
      ReplaceRanges: () => { order.push("edit"); return true },
      SetDecorations: () => { order.push("paint") },
    }
    const onKey = () => ({ consume: true, ops: [{ kind: "undo" as const }], decor: {}, action: "submit" as const })
    const handle = createKeyHandler({ composer: host, enabled: () => true, onKey, log: vi.fn() })
    expect(handle(event)).toEqual({ consume: true, action: "submit" })
    expect(order).toEqual(["edit", "paint"])
  })
  it("passes without reading anything while disabled", () => {
    const onKey = vi.fn()
    expect(createKeyHandler({ composer, enabled: () => false, onKey, log: vi.fn() })(event)).toBe(false)
    expect(onKey).not.toHaveBeenCalled()
  })

  it("hands the controller the key and the view, and maps its result", () => {
    const onKey = vi.fn(() => ({ consume: true, ops: [{ kind: "replace" as const, start: 1, stop: 2, text: "" }], reveal: true }))
    const handle = createKeyHandler({ composer, enabled: () => true, onKey, log: vi.fn() })
    expect(handle(event)).toEqual({ consume: true })
    expect(composer.ReplaceRanges).toHaveBeenCalledWith(onKey.mock.results[0].value.ops, undefined)
    expect(composer.RevealCaret).toHaveBeenCalledAfter(composer.ReplaceRanges)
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
