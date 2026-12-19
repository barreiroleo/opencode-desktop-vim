import { describe, expect, it } from "vitest"
import { createGuardRig } from "./guard-rig"

async function run(text: string, keys: string, options: { cursor?: number } = {}) {
  const rig = createGuardRig(text, options)
  await rig.press(keys)
  return rig
}

describe("z and Z prefixes", () => {
  it("runs gg", async () => {
    const rig = await run("one\ntwo", "Ggg")
    expect(rig.host.snapshot().cursor).toBe(0)
    expect(rig.messages).toEqual([])
  })

  it.each(["zo", "zz", "ZQ"])("discards %s", async (keys) => {
    const rig = await run("foo", keys)
    expect(rig.host.real).toBe("foo")
    expect(rig.engine.mode()).toBe("normal")
    expect(rig.messages).toEqual([`Not supported: ${keys}`])
  })

  it("sends the prompt with ZZ, and cancels a pending operator first", async () => {
    const rig = await run("foo", "ZZ")
    expect(rig.host.commands).toEqual(["submit"])
    expect(rig.messages).toEqual([])
    const pending = await run("foo", "dZZ")
    expect(pending.host.commands).toEqual(["submit"])
    expect(pending.host.real).toBe("foo")
  })

  it("cancels a pending operator", async () => {
    const rig = await run("foo bar", "dzzx")
    expect(rig.host.real).toBe("oo bar")
  })

  it("does not take g as a prefix when it is an argument", async () => {
    const rig = await run("a g b", 'fgx"gyl')
    expect(rig.host.real).toBe("a  b")
    expect(rig.messages).toEqual([])
  })

  it("leaves insert mode alone", async () => {
    const rig = await run("", "ig:/zz")
    expect(rig.host.real).toBe("g:/zz")
  })
})
