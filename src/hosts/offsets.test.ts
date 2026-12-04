import { beforeEach, describe, expect, it } from "vitest"
import { Codec } from "./codec"
import { offsetOfPoint, planRange, readModel, caretPoint } from "./offsets"

let editor: HTMLElement
let codec: Codec

function pill(label: string) {
  const el = document.createElement("span")
  el.dataset.mention = "file"
  el.textContent = label
  return el
}

// "ab😀" + <br> + "c" + pill + ZWSP "d"
function fill() {
  editor.append("ab😀", document.createElement("br"), "c", pill("@f"), "​d")
}

beforeEach(() => {
  editor = document.createElement("div")
  document.body.replaceChildren(editor)
  codec = new Codec()
})

describe("readModel", () => {
  it("reads an editor holding only a br as empty, like the app's parser", () => {
    editor.append(document.createElement("br"))
    const model = readModel(editor, codec)
    expect(model.text).toBe("")
    expect(model.units).toEqual([])
  })

  it.each<[string, (HTMLElement | string)[]]>([
    ["a newline in a text node", ["\n"]],
    ["breaks and zero-width spaces", [document.createElement("br"), "​", document.createElement("br")]],
  ])("reads %s alone as empty too", (_name, nodes) => {
    editor.append(...nodes)
    expect(readModel(editor, codec).units).toEqual([])
  })

  it("keeps a br that follows text", () => {
    editor.append("a", document.createElement("br"))
    expect(readModel(editor, codec).text).toBe("a\n")
  })

  it("counts graphemes, br and pills as one unit and skips zero-width spaces", () => {
    fill()
    const model = readModel(editor, codec)
    expect(model.units).toHaveLength(7) // a b 😀 \n c pill d
    expect(model.text[3]).toBe("\n")
    expect(codec.decode(model.text)).toBe("ab😀\nc@fd")
  })

  it("counts unknown elements by their content, like the app's parser", () => {
    const wrapper = document.createElement("div")
    wrapper.append("x😀", document.createElement("br"), pill("@f"))
    editor.append("a", wrapper, "b")
    const model = readModel(editor, codec)
    expect(model.units).toHaveLength(6) // a x 😀 \n pill b
    expect(model.text[3]).toBe("\n")
    expect(model.unitCount.get(wrapper)).toBe(4)
  })

  it("counts an empty unknown element as nothing", () => {
    editor.append("a", document.createElement("i"), "b")
    expect(readModel(editor, codec).units).toHaveLength(2)
  })
})

describe("unknown elements", () => {
  let wrapper: HTMLElement
  beforeEach(() => {
    wrapper = document.createElement("div")
    wrapper.append("xy", document.createElement("br"), pill("@f"))
    editor.append("a", wrapper, "b")
  })

  it("places a caret inside the element before or after all its content", () => {
    const model = readModel(editor, codec)
    expect(offsetOfPoint(model, wrapper.firstChild!, 0)).toBe(1)
    expect(offsetOfPoint(model, wrapper.firstChild!, 1)).toBe(5)
  })

  it("plans ranges inside the element using the nested parent", () => {
    const model = readModel(editor, codec)
    const { start, end } = planRange(model, 3, 5)
    expect(start).toEqual({ node: wrapper, offset: 1 })
    expect(end).toEqual({ node: wrapper, offset: 3 })
  })
})

describe("offsetOfPoint", () => {
  beforeEach(fill)

  it("counts inside text nodes by grapheme, not code unit", () => {
    const model = readModel(editor, codec)
    expect(offsetOfPoint(model, editor.firstChild!, 4)).toBe(3)
  })

  it("skips the zero-width space", () => {
    const model = readModel(editor, codec)
    const last = editor.lastChild!
    expect(offsetOfPoint(model, last, 1)).toBe(6)
    expect(offsetOfPoint(model, last, 2)).toBe(7)
  })

  it("puts a caret inside a pill before or after it", () => {
    const model = readModel(editor, codec)
    const el = editor.childNodes[3]!
    expect(offsetOfPoint(model, el.firstChild!, 0)).toBe(5)
    expect(offsetOfPoint(model, el.firstChild!, 1)).toBe(6)
  })

  it("maps editor child indices and rejects outside nodes", () => {
    const model = readModel(editor, codec)
    expect(offsetOfPoint(model, editor, 4)).toBe(6)
    expect(offsetOfPoint(model, editor, 99)).toBe(7)
    expect(offsetOfPoint(model, document.body, 0)).toBeUndefined()
  })
})

describe("planRange", () => {
  beforeEach(fill)

  it("covers a whole grapheme and never splits it", () => {
    const model = readModel(editor, codec)
    const { start, end } = planRange(model, 2, 3)
    expect(start).toEqual({ node: editor.firstChild, offset: 2 })
    expect(end).toEqual({ node: editor.firstChild, offset: 4 })
  })

  it("covers a pill as a whole element", () => {
    const model = readModel(editor, codec)
    const { start, end } = planRange(model, 5, 6)
    expect(start).toEqual({ node: editor, offset: 3 })
    expect(end).toEqual({ node: editor, offset: 4 })
  })

  it("spans br, text and pill together", () => {
    const model = readModel(editor, codec)
    const { start, end } = planRange(model, 3, 6)
    expect(start).toEqual({ node: editor, offset: 1 })
    expect(end).toEqual({ node: editor, offset: 4 })
  })

  it("clamps out-of-range offsets", () => {
    const model = readModel(editor, codec)
    const { start, end } = planRange(model, 5, 99)
    expect(start).toEqual({ node: editor, offset: 3 })
    expect(end).toEqual({ node: editor.lastChild, offset: 2 })
  })
})

describe("caretPoint", () => {
  beforeEach(fill)

  it("enters the text after a br, like setCursorPosition", () => {
    const model = readModel(editor, codec)
    expect(caretPoint(model, 4)).toEqual({ node: editor.childNodes[2], offset: 0 })
  })

  it("sits after a pill in the editor, not inside the next text", () => {
    const model = readModel(editor, codec)
    expect(caretPoint(model, 6)).toEqual({ node: editor, offset: 4 })
  })

  it("falls back to the editor start when empty", () => {
    editor.replaceChildren()
    expect(caretPoint(readModel(editor, codec), 0)).toEqual({ node: editor, offset: 0 })
  })
})
