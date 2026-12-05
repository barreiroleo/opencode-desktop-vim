import { describe, expect, it } from "vitest"
import { FakeHost, parseKeys } from "../testing/fakes"
import { GuardedEngine } from "./guard"
import type { CommandLineView, Feature, HostEditor, Key, Mode, VimEngine } from "./ports"

/** An engine that records the keys it gets and declares the features it has. */
class RecordingEngine implements VimEngine {
  readonly keys: string[] = []
  line: CommandLineView | undefined

  constructor(private readonly features: Feature[]) {}

  handleKey(key: Key) {
    this.keys.push(key.key)
    return { consumed: true }
  }
  supports(feature: Feature) {
    return this.features.includes(feature)
  }
  commandLine() {
    return this.line
  }
  mode(): Mode {
    return "normal"
  }
  /** A `g` waits for its second key, like in a real engine. */
  pending() {
    return this.keys.at(-1) === "g"
  }
  focus() {}
  suspend() {}
  reset() {}
}

function press(features: Feature[], sequence: string) {
  const inner = new RecordingEngine(features)
  const guard = new GuardedEngine({ inner })
  const host: HostEditor = new FakeHost("foo")
  for (const key of parseKeys(sequence)) guard.handleKey(key, host)
  return inner.keys.join("")
}

describe("features the engine declares", () => {
  it("reach it instead of being swallowed", () => {
    expect(press([], ":w")).toBe("")
    expect(press(["commandLine"], ":w")).toBe(":w")
    expect(press([], "/a")).toBe("")
    expect(press(["search"], "/a")).toBe("/a")
    // The engine sees the first g, then an Esc that cancels it. The guard drops the rest.
    expect(press([], "gUiw")).toBe("gEscape")
    expect(press(["gCommands"], "gUiw")).toBe("gUiw")
  })

  it("are independent of each other", () => {
    expect(press(["search"], ":w")).toBe("")
    expect(press(["commandLine", "gCommands"], "/a")).toBe("")
  })

  it("leave z commands swallowed", () => {
    expect(press(["commandLine", "search", "gCommands"], "zz")).toBe("")
  })

  it("keep an operator before `i` so a text object argument is not read as a command", () => {
    expect(press(["gCommands"], "gUi'x")).toBe("gUi'x")
  })
})

describe("a command line the engine runs", () => {
  it("gets every key, even those that would start a command or scroll", () => {
    const inner = new RecordingEngine(["commandLine", "search"])
    const guard = new GuardedEngine({ inner })
    const host = new FakeHost("foo")
    guard.handleKey(parseKeys(":")[0]!, host)
    inner.line = { prefix: ":", value: "", cursor: 0 }
    for (const key of parseKeys("z<C-u>g")) guard.handleKey(key, host)
    expect(inner.keys.join("")).toBe(":zug")
  })

  it("is reported to the feedback instead of the pending keys", () => {
    const keys: string[] = []
    const lines: unknown[] = []
    const inner = new RecordingEngine(["commandLine"])
    const feedback = { message: () => {}, keys: (text: string) => keys.push(text), oneShot: () => {}, commandLine: (view: unknown) => lines.push(view) }
    const guard = new GuardedEngine({ inner, feedback })
    inner.line = { prefix: ":", value: "s/a", cursor: 2 }
    guard.handleKey(parseKeys("x")[0]!, new FakeHost("foo"))
    expect(keys.at(-1)).toBe("")
    expect(lines.at(-1)).toEqual({ prefix: ":", value: "s/a", cursor: 2 })
  })
})
