import { describe, expect, it, vi } from "vitest"
import { readConfig } from "./config"

const DEFAULTS = { defaultMode: "insert", modeIndicator: "full", engine: "vimee" }

describe("readConfig", () => {
  it("defaults when options are missing or empty", () => {
    expect(readConfig(undefined)).toEqual(DEFAULTS)
    expect(readConfig({ vim: {} })).toEqual(DEFAULTS)
  })

  it("reads valid values under vim", () => {
    expect(readConfig({ vim: { defaultMode: "normal", modeIndicator: "none", engine: "cmvim" } })).toEqual({
      defaultMode: "normal",
      modeIndicator: "none",
      engine: "cmvim",
    })
  })

  it("falls back to defaults and warns once per invalid value", () => {
    const warn = vi.fn()
    expect(readConfig({ vim: { defaultMode: "visual", modeIndicator: 3, engine: "vim" } }, warn)).toEqual(DEFAULTS)
    expect(warn).toHaveBeenCalledTimes(3)
  })
})
