import { describe, expect, it } from "vitest"
import { createRig } from "../../testing/rig"

describe("cmvim engine", () => {
  it("drops U with a message and leaves the text alone", async () => {
    const messages: string[] = []
    const rig = createRig("abc def", { engine: "cmvim", onMessage: (message) => messages.push(message) })
    await rig.press("xxU")
    expect(rig.host.real).toBe("c def")
    expect(messages).toEqual(["Not supported: U"])
  })

  it("keeps U for uppercasing a visual selection", async () => {
    const rig = createRig("abc def", { engine: "cmvim" })
    await rig.press("viwU")
    expect(rig.host.real).toBe("ABC def")
  })
})
