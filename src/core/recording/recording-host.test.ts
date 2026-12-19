import { describe, expect, it } from "vitest"
import type { HostView, KeyResult, ViewPill } from "../key-result"
import { RecordingHost } from "./recording-host"

const view = (text: string, caret = 0, undoDepth = 0, pills: ViewPill[] = []): HostView => ({
  text,
  selection: { anchor: caret, focus: caret },
  pills,
  undoDepth,
  popoverOpen: false,
  composing: false,
})

/** Runs `body` as one key over `text`. */
function key(host: RecordingHost, v: HostView, body: (host: RecordingHost) => void, consume = true): KeyResult {
  host.begin(v)
  body(host)
  return host.finish(consume)
}

describe("RecordingHost edits", () => {
  it("merges the edits of a key into one minimal replace", () => {
    const result = key(new RecordingHost(), view("hello world"), (h) => {
      h.replace(0, 5, "howdy")
      h.replace(5, 6, "")
    })
    expect(result.ops).toEqual([{ kind: "replace", start: 1, stop: 6, text: "owdy" }])
    expect(result.selection).toEqual({ anchor: 5, focus: 5 })
  })

  it("answers pass without ops when the key changed nothing and was not consumed", () => {
    expect(key(new RecordingHost(), view("abc"), () => {}, false)).toEqual({ consume: false, ops: [] })
  })

  it("keeps the selection when a consumed key only moved the caret", () => {
    const result = key(new RecordingHost(), view("abc"), (h) => h.setCursor(2))
    expect(result).toMatchObject({ consume: true, ops: [], selection: { anchor: 2, focus: 2 } })
  })

  it("works on units, so a surrogate pair is one unit and a replace never splits it", () => {
    const result = key(new RecordingHost(), view("a😀b", 1), (h) => {
      expect(h.snapshot()).toEqual({ text: expect.stringMatching(/^a.b$/), cursor: 1 })
      h.replace(1, 2, "")
    })
    expect(result.ops).toEqual([{ kind: "replace", start: 1, stop: 3, text: "" }])
  })

  it("removes the pill the engine removed, not an equal one", () => {
    const pills = [
      { start: 0, stop: 4, id: "a" },
      { start: 4, stop: 8, id: "b" },
    ]
    const result = key(new RecordingHost(), view("@foo@foo", 0, 0, pills), (h) => h.replace(0, 1, ""))
    expect(result.ops).toEqual([{ kind: "replace", start: 0, stop: 4, text: "" }])
  })

  it("maps the action of a dispatched command", () => {
    expect(key(new RecordingHost(), view("a"), (h) => h.dispatch("submit")).action).toBe("submit")
  })
})

describe("RecordingHost undo", () => {
  /** A change at depth 3 and typing after it, as the host would show it on the next keys. */
  function changeAndType() {
    const host = new RecordingHost()
    key(host, view("one two", 0, 3), (h) => {
      h.markChange()
      h.replace(0, 3, "")
    })
    key(host, view(" two", 0, 4), () => {}, false)
    key(host, view("X two", 1, 5), () => {}, false)
    return host
  }

  it("undoes a change and the text typed after it with as many steps as they took", () => {
    const host = changeAndType()
    const result = key(host, view("X two", 1, 5), (h) => expect(h.undo()).toBe(true))
    expect(result.ops).toEqual([{ kind: "undo" }, { kind: "undo" }])
    expect(host.snapshot().text).toBe("one two")
  })

  it("flushes the pending replace before the undo op", () => {
    const result = key(new RecordingHost(), view("abc", 0, 2), (h) => {
      h.replace(0, 1, "X")
      h.undo()
    })
    expect(result.ops).toEqual([{ kind: "replace", start: 0, stop: 1, text: "X" }, { kind: "undo" }])
  })

  it("undoes one step when no change was recorded, and nothing at the start of the history", () => {
    const host = new RecordingHost()
    expect(key(host, view("a", 0, 2), (h) => h.undo()).ops).toEqual([{ kind: "undo" }])
    expect(key(host, view("a", 0, 0), (h) => expect(h.undo()).toBe(false), false).ops).toEqual([])
  })

  it("redoes the steps an undo took, and nothing else", () => {
    const host = changeAndType()
    key(host, view("X two", 1, 5), (h) => h.undo())
    expect(key(host, view("one two", 0, 3), (h) => expect(h.redo()).toBe(true)).ops).toEqual([{ kind: "redo" }, { kind: "redo" }])
    expect(key(host, view("X two", 1, 5), (h) => expect(h.redo()).toBe(false), false).ops).toEqual([])
  })

  it("forgets what can be redone when the text changed behind its back", () => {
    const host = changeAndType()
    key(host, view("X two", 1, 5), (h) => h.undo())
    key(host, view("typed", 0, 4), () => {}, false)
    key(host, view("typed", 0, 4), (h) => expect(h.redo()).toBe(false), false)
  })
})

describe("RecordingHost outside a key", () => {
  it("delivers late edits as one result", async () => {
    const delivered: KeyResult[] = []
    const host = new RecordingHost({ onDeferred: (result) => delivered.push(result) })
    key(host, view("abc", 1), () => {}, false)
    host.replace(1, 1, "XY")
    host.setCursor(2)
    await Promise.resolve()
    expect(delivered).toEqual([{ consume: true, ops: [{ kind: "replace", start: 1, stop: 1, text: "XY" }], reveal: true, selection: { anchor: 2, focus: 2 } }])
  })
})

describe("RecordingHost realRanges", () => {
  it("maps unit spans to UTF-16 ranges that keep a surrogate pair whole", () => {
    const host = new RecordingHost()
    host.begin(view("a😀b\nc😀d"))
    expect(host.realRanges([[1, 2], [5, 6]])).toEqual([[1, 3], [6, 8]])
  })

  it("covers the whole pill of a unit and drops empty spans", () => {
    const host = new RecordingHost()
    host.begin(view("a @file z", 0, 0, [{ start: 2, stop: 7, id: "f" }]))
    expect(host.realRanges([[2, 3], [4, 4]])).toEqual([[2, 7]])
  })
})
