import { describe, expect, it, vi } from "vitest"
import { createDecorationSink } from "./decorations"

describe("createDecorationSink", () => {
  it("is absent on a host without SetDecorations", () => {
    expect(createDecorationSink({ Text: () => "" }, vi.fn())).toBeUndefined()
  })

  it("calls SetDecorations on the composer", () => {
    const composer = { calls: [] as unknown[], SetDecorations(this: { calls: unknown[] }, decor: unknown) { this.calls.push(decor) } }
    createDecorationSink(composer, vi.fn())!({ block: true })
    expect(composer.calls).toEqual([{ block: true }])
  })

  it("logs a failing call once and does not throw", () => {
    const log = vi.fn()
    const sink = createDecorationSink({ SetDecorations: () => { throw new Error("no composer") } }, log)!
    sink({})
    sink({})
    expect(log).toHaveBeenCalledTimes(1)
  })
})
