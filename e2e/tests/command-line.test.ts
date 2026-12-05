import { describe, expect, test } from "vitest"
import { composer } from "../support/harness.ts"
import { commandLine, keydown, normalAt, press, screenshot, text, type } from "../support/page.ts"

describe("command line", () => {
  const page = composer()

  test(":s shows as typed and runs on Enter", async () => {
    await normalAt(page(), "foo one foo two foo")
    await type(page(), ":s/foo/bar")
    expect(await commandLine(page())).toBe(":s/foo/bar")
    await screenshot(page(), "command-line")
    await press(page(), "Enter")
    expect(await text(page())).toBe("bar one foo two foo")
  })

  test(":s///g replaces every match", async () => {
    await normalAt(page(), "foo a foo b foo")
    await type(page(), ":s/foo/X/g")
    await press(page(), "Enter")
    expect(await text(page())).toBe("X a X b X")
  })

  test("the caret edits the line", async () => {
    await normalAt(page(), "foo")
    await type(page(), ":s/foo/bar")
    await press(page(), "Home", "ArrowRight")
    await type(page(), "X")
    expect(await commandLine(page())).toBe(":sX/foo/bar")
    await press(page(), "End", "Control+u")
    expect(await commandLine(page())).toBe(":")
    await press(page(), "Escape")
  })

  test("Esc, Ctrl-C and Ctrl-[ close the line, and Backspace on an empty one does too", async () => {
    await normalAt(page(), "foo")
    for (const key of ["Escape", "Control+c", "Control+["]) {
      await type(page(), ":zz")
      await press(page(), key)
      expect(await commandLine(page()), key).toBeNull()
    }
    await type(page(), ":ab")
    await press(page(), "Backspace", "Backspace")
    expect(await commandLine(page())).toBe(":")
    await press(page(), "Backspace")
    expect(await commandLine(page())).toBeNull()
  })

  test("a search echoes, the echo fades, and n and N move between matches", async () => {
    await normalAt(page(), "foo a foo b foo")
    await type(page(), "/foo")
    await press(page(), "Enter")
    expect(await commandLine(page())).toBe("/foo")
    await expect.poll(() => commandLine(page()), { timeout: 5_000 }).toBeNull()
    await type(page(), "nx")
    await type(page(), "Nx")
    expect(await text(page())).toBe("foo a oo b oo")
  })

  test("? searches backwards", async () => {
    await normalAt(page(), "foo a foo b foo", "$")
    await type(page(), "?foo")
    await press(page(), "Enter")
    expect(await commandLine(page())).toBe("?foo")
    await type(page(), "x")
    expect(await text(page())).toBe("foo a foo b oo")
  })

  test("a failed search and an unknown command say so", async () => {
    await normalAt(page(), "foo")
    await type(page(), "/zzz")
    await press(page(), "Enter")
    expect(await commandLine(page())).toBe("E486: Pattern not found: zzz")
    await screenshot(page(), "command-line-error")
    await type(page(), ":nosuchcmd")
    await press(page(), "Enter")
    expect(await commandLine(page())).toBe("E492: Not an editor command: nosuchcmd")
  })

  test("Up and Down recall earlier commands, and typing edits the recalled one", async () => {
    await normalAt(page(), "foo")
    for (const command of [":zzaa", ":zzbb"]) {
      await type(page(), command)
      await press(page(), "Enter")
      await expect.poll(() => commandLine(page()), { timeout: 5_000 }).toBe("E492: Not an editor command: " + command.slice(1))
      await expect.poll(() => commandLine(page()), { timeout: 5_000 }).toBeNull()
    }
    await type(page(), ":")
    await press(page(), "ArrowUp")
    expect(await commandLine(page())).toBe(":zzbb")
    await press(page(), "ArrowUp")
    expect(await commandLine(page())).toBe(":zzaa")
    await type(page(), "x")
    await press(page(), "ArrowDown")
    expect(await commandLine(page())).toBe(":zzaax")
    await press(page(), "Escape")
  })

  test("Backspace and the arrows treat an emoji, even a family one, as one character", async () => {
    await normalAt(page(), "foo")
    await type(page(), ":a")
    await keydown(page(), { key: "😀" })
    expect(await commandLine(page())).toBe(":a😀")
    await press(page(), "Backspace")
    expect(await commandLine(page())).toBe(":a")
    await keydown(page(), { key: "👨‍👩‍👧" })
    await keydown(page(), { key: "b" })
    await press(page(), "ArrowLeft", "ArrowLeft", "Backspace")
    expect(await commandLine(page())).toBe(":👨‍👩‍👧b")
    await press(page(), "Escape")
  })

  test("U says it is not supported and leaves the text", async () => {
    await normalAt(page(), "abc def")
    await type(page(), "xU")
    expect(await commandLine(page())).toBe("Not supported: U")
    expect(await text(page())).toBe("bc def")
  })
})
