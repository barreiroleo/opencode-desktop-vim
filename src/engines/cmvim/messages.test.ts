import { describe, expect, it } from "vitest"
import { vimMessage } from "./messages"

describe("vimMessage", () => {
  it("words a search miss and a bad command like Vim", () => {
    expect(vimMessage("No match found /zzz/im (set nopcre to use Vim regexps)")).toBe("E486: Pattern not found: zzz")
    expect(vimMessage('Not an editor command ":nosuchcmd"')).toBe("E492: Not an editor command: nosuchcmd")
  })

  it("drops the core's regexp hint and keeps other messages", () => {
    expect(vimMessage("Found 3 matches for pattern: /foo/im (set nopcre to use Vim regexps)")).toBe("Found 3 matches for pattern: /foo/im")
    expect(vimMessage("Not supported: U")).toBe("Not supported: U")
  })
})
