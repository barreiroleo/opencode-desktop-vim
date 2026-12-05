import { describe, expect, it } from "vitest"
import { vimMessage } from "./messages"

describe("vimMessage", () => {
  it("drops the core's regexp hint and keeps other messages", () => {
    expect(vimMessage("Found 3 matches for pattern: /foo/im (set nopcre to use Vim regexps)")).toBe("Found 3 matches for pattern: /foo/im")
    expect(vimMessage("Not supported: U")).toBe("Not supported: U")
  })
})
