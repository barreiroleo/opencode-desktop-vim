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

  it("clears a message after 1.5 seconds", () => {
    const { status, timers } = make()
    status.message("Already at oldest change")
    expect(status.current.message).toBe("Already at oldest change")
    expect(timers[0]!.ms).toBe(MESSAGE_MS)
    timers[0]!.fn()
    expect(status.current.message).toBe("")
  })

  it("restarts the timer for a newer message", () => {
    const { status, timers } = make()
    status.message("one")
    status.message("two")
    expect(timers[0]!.cancelled).toBe(true)
    expect(status.current.message).toBe("two")
  })
})
