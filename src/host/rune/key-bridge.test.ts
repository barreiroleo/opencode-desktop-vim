import { describe, expect, it } from "vitest"
import { toKey } from "./key-bridge"

const base = { shift: false, ctrl: false, alt: false, meta: false }

describe("toKey", () => {
  it("names Space as a space", () => {
    expect(toKey({ ...base, key: "Space" }).key).toBe(" ")
    expect(toKey({ ...base, key: " ", text: " " }).key).toBe(" ")
  })

  it("keeps typed characters and named keys", () => {
    expect(toKey({ ...base, key: "A", text: "A", shift: true })).toEqual({ key: "A", ctrl: false, alt: false, meta: false, shift: true })
    expect(toKey({ ...base, key: "Escape" }).key).toBe("Escape")
    expect(toKey({ ...base, key: "ArrowLeft" }).key).toBe("ArrowLeft")
  })

  it("lowercases the letter of a Ctrl chord without Shift", () => {
    expect(toKey({ ...base, key: "R", ctrl: true }).key).toBe("r")
    expect(toKey({ ...base, key: "R", ctrl: true, shift: true }).key).toBe("R")
  })

  it("carries the modifiers", () => {
    expect(toKey({ ...base, key: "a", alt: true, meta: true })).toMatchObject({ alt: true, meta: true })
  })
})
