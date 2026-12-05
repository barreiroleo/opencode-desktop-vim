import { describe, expect } from "vitest"
import { ENGINES, contract } from "../../testing/contract"
import { hasNvim, runNvim, type NvimResult } from "../../testing/nvim-reference"
import { AUDIT_CASES } from "./audit-cases"

const usesUndo = (keys: string) => keys.includes("u") || keys.includes("<C-r>")

/** Neovim's answer for every case it can run. The host decides the caret after undo, so those compare text only. */
function references(): Array<{ title: string; text: string; keys: string; reference: NvimResult }> {
  if (!hasNvim) return []
  return AUDIT_CASES.flatMap(([name, text, keys]) => {
    try {
      return [{ title: `${name}: ${keys}`, text, keys, reference: runNvim(text, keys) }]
    } catch {
      return []
    }
  })
}

const CASES = references()

describe.skipIf(!hasNvim).each(ENGINES)("%s engine audit against Neovim", (engine) => {
  const { it, createRig } = contract(engine)

  for (const { title, text, keys, reference } of CASES) {
    it(title, async () => {
      const rig = createRig(text)
      await rig.press(keys)
      const { text: encoded, cursor } = rig.host.snapshot()
      const lines = encoded.slice(0, cursor).split("\n")
      expect(rig.host.real).toBe(reference.text)
      if (usesUndo(keys)) return
      expect({ line: lines.length - 1, col: lines.at(-1)!.length }).toEqual({ line: reference.line, col: reference.col })
    })
  }
})
