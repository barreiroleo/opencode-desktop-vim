import { describe, expect, it, vi } from "vitest"
import { readConfig } from "./config"

const DEFAULTS = { composer: { modeIndicator: true, modeBorder: true }, statusBar: false }

describe("readConfig", () => {
  it("defaults when options are missing or empty", () => {
    expect(readConfig(undefined)).toEqual(DEFAULTS)
    expect(readConfig({ vim: {} })).toEqual(DEFAULTS)
  })

  it("reads the nested options under vim, or directly in the options", () => {
    const vim = { composer: { modeIndicator: false }, statusBar: true }
    const expected = { composer: { modeIndicator: false, modeBorder: true }, statusBar: true }
    expect(readConfig({ vim })).toEqual(expected)
    expect(readConfig(vim)).toEqual(expected)
  })

  it("falls back to defaults and warns once per invalid value", () => {
    const warn = vi.fn()
    expect(readConfig({ vim: { composer: { modeIndicator: "no", modeBorder: 0 }, statusBar: "yes" } }, warn)).toEqual(DEFAULTS)
    expect(warn).toHaveBeenCalledTimes(3)
  })

  it("warns about a composer that is not an object, and ignores unknown and removed keys", () => {
    const warn = vi.fn()
    expect(readConfig({ vim: { composer: true, defaultMode: "normal", modeIndicator: "none", extra: 1 } }, warn)).toEqual(DEFAULTS)
    expect(warn).toHaveBeenCalledTimes(1)
  })
})
