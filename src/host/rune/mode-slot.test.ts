import { describe, expect, it } from "vitest"
import { registerModeSlot } from "./mode-slot"
import { readConfig } from "../../config"
import type { StatusView } from "../../core/status"

function setup() {
  let slot: any
  const ctx = { AddSlot: (s: unknown) => (slot = s) } as any
  const state = { view: { mode: "insert", keys: "", message: "", notice: "", oneShot: false } as StatusView, version: 0 }
  const changed = { Version: () => state.version } as any
  registerModeSlot(ctx, { changed, enabled: () => true, view: () => state.view, config: readConfig({}), ui: { text: (text: string) => ({ text }) } })
  // A memo that returns its cached result while the key is unchanged, as the host's does.
  const cache = new Map<string, { key: string; value: unknown }>()
  const v = {
    Memo: (id: string, key: string, build: () => unknown) => {
      const hit = cache.get(id)
      if (hit?.key === key) return hit.value
      const value = build()
      cache.set(id, { key, value })
      return value
    },
  }
  return { state, render: () => slot.render(v) }
}

describe("mode slot", () => {
  it("shows the current mode even when the signal version has not moved", () => {
    const { state, render } = setup()
    expect(render().text).toBe("INSERT")
    state.view = { ...state.view, mode: "normal" }
    expect(render().text).toBe("NORMAL")
    state.view = { ...state.view, keys: "g" }
    expect(render().text).toBe("NORMAL g")
  })
})
