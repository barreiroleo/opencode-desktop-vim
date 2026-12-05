import { describe, expect, it } from "vitest"
import { muteSpellcheck, restoreSpellcheck } from "./spellcheck"

const make = (spellcheck?: string) => {
  const el = document.createElement("div")
  if (spellcheck !== undefined) el.setAttribute("spellcheck", spellcheck)
  return el
}

describe("spellcheck", () => {
  it("is off while muted and removed again when the editor had no setting", () => {
    const el = make()
    muteSpellcheck(el)
    expect(el.getAttribute("spellcheck")).toBe("false")
    restoreSpellcheck(el)
    expect(el.hasAttribute("spellcheck")).toBe(false)
  })

  it("restores the editor's own setting, even after muting twice", () => {
    const el = make("true")
    muteSpellcheck(el)
    muteSpellcheck(el)
    restoreSpellcheck(el)
    expect(el.getAttribute("spellcheck")).toBe("true")
  })

  it("leaves an editor that was never muted alone", () => {
    const el = make("true")
    restoreSpellcheck(el)
    expect(el.getAttribute("spellcheck")).toBe("true")
  })
})
