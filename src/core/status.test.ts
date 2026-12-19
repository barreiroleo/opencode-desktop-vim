import { describe, expect, it } from "vitest"
import { MESSAGE_MS, StatusLine, type StatusView } from "./status"

function make() {
  const views: StatusView[] = []
  const timers: Array<{ fn: () => void; ms: number; cancelled: boolean }> = []
  const status = new StatusLine("normal", (view) => views.push(view), (fn, ms) => {
    const timer = { fn, ms, cancelled: false }
    timers.push(timer)
    return () => (timer.cancelled = true)
  })
  return { status, views, timers }
}

describe("StatusLine", () => {
  it("publishes only real changes", () => {
    const { status, views } = make()
    status.keys("2d")
    status.keys("2d")
    status.setMode("normal")
    expect(views.map((view) => view.keys)).toEqual(["2d"])
  })

  it("clears a message after 2 seconds", () => {
    const { status, timers } = make()
    status.message("Already at oldest change")
    expect(status.current.message).toBe("Already at oldest change")
    expect(timers[0]!.ms).toBe(MESSAGE_MS)
    timers[0]!.fn()
    expect(status.current.message).toBe("")
  })

  it("clears a message that asks for a shorter time sooner", () => {
    const { status, timers } = make()
    status.message("3 lines yanked", 800)
    expect(timers.at(-1)!.ms).toBe(800)
    timers.at(-1)!.fn()
    expect(status.current.message).toBe("")
  })

  it("publishes the command line, and opening one clears the message", () => {
    const { status, timers } = make()
    status.message("Pattern not found: x")
    status.commandLine({ prefix: ":", value: "s", cursor: 1 })
    expect(status.current).toMatchObject({ message: "", commandLine: { prefix: ":", value: "s", cursor: 1 } })
    expect(timers[0]!.cancelled).toBe(true)
  })

  it("keeps a message that arrives as the command line closes", () => {
    const { status } = make()
    status.commandLine({ prefix: ":", value: "nosuch", cursor: 6 })
    status.message("Not an editor command: nosuch")
    status.commandLine(undefined)
    expect(status.current).toMatchObject({ message: "Not an editor command: nosuch", commandLine: undefined })
  })

  it("publishes an unchanged command line once", () => {
    const { status, views } = make()
    status.commandLine({ prefix: "/", value: "a", cursor: 1 })
    status.commandLine({ prefix: "/", value: "a", cursor: 1 })
    expect(views).toHaveLength(1)
  })

  it("restarts the timer for a newer message", () => {
    const { status, timers } = make()
    status.message("one")
    status.message("two")
    expect(timers[0]!.cancelled).toBe(true)
    expect(status.current.message).toBe("two")
  })
})
