import { beforeEach, describe, expect, it } from "vitest"
import { Codec } from "../core/codec"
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

  it.each([
    ["before all its content", 0, 1],
    ["after all its content", 1, 5],
  ])("places a caret inside the element %s", (_name, offset, expected) => {
    expect(offsetOfPoint(readModel(editor, codec), wrapper.firstChild!, offset)).toBe(expected)
  })

  it("plans ranges inside the element using the nested parent", () => {
    const { start, end } = planRange(readModel(editor, codec), 3, 5)
    expect(start).toEqual({ node: wrapper, offset: 1 })
    expect(end).toEqual({ node: wrapper, offset: 3 })
  })
})

// The fixture is "ab😀" + <br> + "c" + pill + ZWSP "d". Nodes are looked up lazily, after fill() ran.
type Lookup = () => Node

describe("with text, br, pill and zero-width space", () => {
  beforeEach(fill)

  const text: Lookup = () => editor.firstChild!
  const after: Lookup = () => editor.childNodes[2]!
  const pillText: Lookup = () => editor.childNodes[3]!.firstChild!
  const last: Lookup = () => editor.lastChild!
  const root: Lookup = () => editor
  const body: Lookup = () => document.body

  it.each<[string, Lookup, number, number | undefined]>([
    ["counts text by grapheme, not code unit", text, 4, 3],
    ["skips the zero-width space (before d)", last, 1, 6],
    ["skips the zero-width space (after d)", last, 2, 7],
    ["puts a caret before a pill", pillText, 0, 5],
    ["puts a caret after a pill", pillText, 1, 6],
    ["maps an editor child index", root, 4, 6],
    ["clamps an editor child index", root, 99, 7],
    ["rejects nodes outside the editor", body, 0, undefined],
  ])("offsetOfPoint %s", (_name, node, offset, expected) => {
    expect(offsetOfPoint(readModel(editor, codec), node(), offset)).toBe(expected)
  })

  it.each<[string, number, number, [Lookup, number], [Lookup, number]]>([
    ["covers a whole grapheme and never splits it", 2, 3, [text, 2], [text, 4]],
    ["covers a pill as a whole element", 5, 6, [root, 3], [root, 4]],
    ["spans br, text and pill together", 3, 6, [root, 1], [root, 4]],
    ["clamps out-of-range offsets", 5, 99, [root, 3], [last, 2]],
  ])("planRange %s", (_name, from, to, [startNode, startOffset], [endNode, endOffset]) => {
    const { start, end } = planRange(readModel(editor, codec), from, to)
    expect(start).toEqual({ node: startNode(), offset: startOffset })
    expect(end).toEqual({ node: endNode(), offset: endOffset })
  })

  it.each<[string, number, Lookup, number]>([
    ["enters the text after a br, like setCursorPosition", 4, after, 0],
    ["sits after a pill in the editor, not inside the next text", 6, root, 4],
  ])("caretPoint %s", (_name, offset, node, expected) => {
    expect(caretPoint(readModel(editor, codec), offset)).toEqual({ node: node(), offset: expected })
  })

  it("caretPoint falls back to the editor start when empty", () => {
    editor.replaceChildren()
    expect(caretPoint(readModel(editor, codec), 0)).toEqual({ node: editor, offset: 0 })
  })
})
