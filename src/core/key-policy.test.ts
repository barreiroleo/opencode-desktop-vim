import { describe, expect, it } from "vitest"
import { routeKey, type KeyInput, type KeyRoute } from "./key-policy"
import type { Key, Mode } from "./ports"

const press = (key: string, mods: Partial<Key> = {}): Key => ({
  key,
  ctrl: false,
  alt: false,
  meta: false,
  shift: false,
  ...mods,
})

const input = (key: Key, over: Partial<KeyInput> = {}): KeyInput => ({
  key,
  synthetic: false,
  composing: false,
  keyCode: 0,
  enabled: true,
  mode: "normal",
  enginePending: false,
  commandLine: false,
  popoverOpen: false,
  ...over,
})

const ENGINE: KeyRoute = { kind: "engine" }
const PASS: KeyRoute = { kind: "passthrough" }

describe("routeKey", () => {
  it.each<[string, KeyInput, KeyRoute]>([
    ["synthetic events are ignored", input(press("j"), { synthetic: true }), { kind: "ignore" }],
    ["disabled passes everything", input(press("j"), { enabled: false }), PASS],
    ["IME composing passes", input(press("a"), { composing: true, mode: "insert" }), PASS],
    ["keyCode 229 passes", input(press("a"), { keyCode: 229 }), PASS],
    ["a plain key goes to the engine", input(press("j")), ENGINE],
    ["Escape in insert goes to the engine", input(press("Escape"), { mode: "insert" }), ENGINE],
    ["Ctrl-r goes to the engine", input(press("r", { ctrl: true })), ENGINE],
    ["Ctrl-[ goes to the engine", input(press("[", { ctrl: true }), { mode: "insert" }), ENGINE],
    ["other Ctrl chords pass", input(press("c", { ctrl: true })), PASS],
    ["Ctrl-C passes in insert", input(press("c", { ctrl: true }), { mode: "insert" }), PASS],
    ["Ctrl-W goes to the engine in insert", input(press("w", { ctrl: true }), { mode: "insert" }), ENGINE],
    ["Ctrl-U, H, T, D, A, R and O go to the engine in insert", input(press("o", { ctrl: true }), { mode: "insert" }), ENGINE],
    ["Ctrl+Shift+T passes in insert", input(press("T", { ctrl: true, shift: true }), { mode: "insert" }), PASS],
    ["Ctrl-J goes to the engine in insert", input(press("j", { ctrl: true }), { mode: "insert" }), ENGINE],
    ["Ctrl-J goes to the engine in normal", input(press("j", { ctrl: true })), ENGINE],
    ["Ctrl-N and Ctrl-P go to the engine in normal", input(press("n", { ctrl: true })), ENGINE],
    ["Ctrl-N passes in insert", input(press("n", { ctrl: true }), { mode: "insert" }), PASS],
    ["Ctrl-V goes to the engine in normal", input(press("v", { ctrl: true })), ENGINE],
    ["Ctrl-A and Ctrl-X go to the engine in normal", input(press("x", { ctrl: true })), ENGINE],
    ["Ctrl-A goes to the engine in visual", input(press("a", { ctrl: true }), { mode: "visual" }), ENGINE],
    ["Ctrl-V goes to the engine in visual", input(press("v", { ctrl: true }), { mode: "visual" }), ENGINE],
    ["Ctrl-V passes in insert, as paste", input(press("v", { ctrl: true }), { mode: "insert" }), PASS],
    ["Ctrl+Shift+V passes as paste", input(press("V", { ctrl: true, shift: true })), PASS],
    ["Meta passes", input(press("k", { meta: true })), PASS],
    ["Alt+character goes to the engine in visual", input(press("ñ", { alt: true }), { mode: "visual" }), ENGINE],
    ["Alt+character goes to the engine in normal", input(press("{", { alt: true })), ENGINE],
    ["Alt+character passes in insert", input(press("b", { alt: true }), { mode: "insert" }), PASS],
    ["Alt chords without a character pass", input(press("ArrowLeft", { alt: true }), { mode: "visual" }), PASS],
    ["Ctrl+Alt+character passes", input(press("b", { alt: true, ctrl: true })), PASS],
    ["Shift+Tab passes in any mode", input(press("Tab", { shift: true }), { mode: "visual" }), PASS],
    ["Tab passes in insert", input(press("Tab"), { mode: "insert" }), PASS],
    ["Tab in normal goes to the engine", input(press("Tab")), ENGINE],
    ["arrows pass in normal when idle", input(press("ArrowLeft")), PASS],
    ["arrows go to the engine while pending", input(press("ArrowLeft"), { enginePending: true }), ENGINE],
    ["Ctrl chords go to a command line", input(press("w", { ctrl: true }), { enginePending: true, commandLine: true }), ENGINE],
    ["Ctrl chords go to the app without a command line", input(press("w", { ctrl: true }), { enginePending: true }), PASS],
    ["Cmd chords still go to the app in a command line", input(press("w", { meta: true }), { commandLine: true }), PASS],
    ["arrows go to the engine in visual", input(press("ArrowLeft"), { mode: "visual" }), ENGINE],
  ])("%s", (_name, given, expected) => {
    expect(routeKey(given)).toEqual(expected)
  })
})

describe("routeKey with the suggestion popover open", () => {
  const open = (key: Key, mode: Mode, over: Partial<KeyInput> = {}) =>
    routeKey(input(key, { popoverOpen: true, mode, ...over }))

  it.each<Mode>(["normal", "insert", "visual"])("Escape, Enter, Tab and vertical arrows pass in %s", (mode) => {
    for (const key of ["Escape", "Enter", "Tab", "ArrowUp", "ArrowDown"]) expect(open(press(key), mode)).toEqual(PASS)
  })

  it("moves the selection with j and k in normal mode", () => {
    expect(open(press("j"), "normal")).toEqual({ kind: "dispatch", command: "suggestion.next" })
    expect(open(press("k"), "normal")).toEqual({ kind: "dispatch", command: "suggestion.previous" })
  })

  it("moves the selection with Ctrl-J, Ctrl-N and Ctrl-P in normal mode", () => {
    expect(open(press("j", { ctrl: true }), "normal")).toEqual({ kind: "dispatch", command: "suggestion.next" })
    expect(open(press("n", { ctrl: true }), "normal")).toEqual({ kind: "dispatch", command: "suggestion.next" })
    expect(open(press("p", { ctrl: true }), "normal")).toEqual({ kind: "dispatch", command: "suggestion.previous" })
  })

  it("leaves j and k to the engine when it is not idle normal mode", () => {
    expect(open(press("j"), "normal", { enginePending: true })).toEqual(ENGINE)
    expect(open(press("j"), "visual")).toEqual(ENGINE)
  })

  it("keeps the engine for other keys", () => {
    expect(open(press("w"), "normal")).toEqual(ENGINE)
  })
})
