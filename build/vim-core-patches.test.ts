// @vitest-environment node
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { applyPatches, PATCHES } from "./vim-core-patches.mjs"

const vim = readFileSync(new URL("../node_modules/@replit/codemirror-vim-core/vim.js", import.meta.url), "utf8")

describe("vim.js patches", () => {
  it("apply to the installed library", () => {
    const patched = applyPatches(vim)
    expect(patched).toContain("class ChangeQueue")
    expect(patched).not.toContain("slice.call(arguments")
  })

  it.each(PATCHES.map((patch) => [patch.name, patch] as const))("fail loudly when %s no longer matches", (_name, patch) => {
    expect(() => applyPatches("// a different vim.js", [patch])).toThrow(/expected/)
  })
})
