import { describe, expect, it, vi } from "vitest"
import { readConfig } from "./config"

describe("readConfig", () => {
  it("defaults when options are missing or empty", () => {
    expect(readConfig(undefined)).toEqual({ defaultMode: "insert", modeIndicator: "full" })
    expect(readConfig({ vim: {} })).toEqual({ defaultMode: "insert", modeIndicator: "full" })
  })

  it("reads valid values under vim", () => {
    expect(readConfig({ vim: { defaultMode: "normal", modeIndicator: "none" } })).toEqual({
      defaultMode: "normal",
      modeIndicator: "none",
    })
  })

  it("falls back to defaults and warns once per invalid value", () => {
    const warn = vi.fn()
    expect(readConfig({ vim: { defaultMode: "visual", modeIndicator: 3 } }, warn)).toEqual({
      defaultMode: "insert",
      modeIndicator: "full",
    })
    expect(warn).toHaveBeenCalledTimes(2)
  })
})
