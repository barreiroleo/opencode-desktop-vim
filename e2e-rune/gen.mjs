// Writes e2e-rune/scripts/*.json (headless scripts of opencode-desktop) and e2e-rune/scenarios.json (what each must leave).
// Run: node e2e-rune/gen.mjs
//
// A step is a string typed one key at a time, or {key, shift?} for one named key. The composer starts in insert mode,
// so typed text goes in natively and `ESC` enters normal mode. Expectations:
//   {text}          the prompt's text is exactly this
//   {contains}      some element outside the prompt shows this text
//   {absent}        no element shows it
//   {submitted}     the prompt is empty and the sent text is on screen
// `mayFail` marks the ones that depend on host behaviour the plugin cannot control (see README.md).
import { writeFileSync } from "node:fs"

const ESC = { key: "Escape" }
const ENTER = { key: "Enter" }
const SHIFT_ENTER = { key: "Enter", shift: true }

const scenarios = [
  { name: "01-delete-char", steps: ["hola mundo", ESC, "0x"], expect: { text: "ola mundo" } },
  { name: "02-change-word", steps: ["hello world", ESC, "0wcwfoo", ESC], expect: { text: "hello foo" } },
  { name: "03-undo-change", steps: ["hello world", ESC, "0wcwfoo", ESC, "u"], expect: { text: "hello world" }, mayFail: "one `u` must undo the change and the typed text, which needs the host's undo depth" },
  { name: "04-delete-line", steps: ["one", SHIFT_ENTER, "two", SHIFT_ENTER, "three", ESC, "ggdd"], expect: { text: "two\nthree" } },
  { name: "05-count-word", steps: ["a b c d e", ESC, "03wx"], expect: { text: "a b c  e" } },
  { name: "06-change-inner-word", steps: ["foo bar baz", ESC, "0wciwXY", ESC], expect: { text: "foo XY baz" } },
  { name: "07-dot-repeat", steps: ["one two three", ESC, "0dw."], expect: { text: "three" } },
  { name: "08-yank-put-line", steps: ["abc", ESC, "yyp"], expect: { text: "abc\nabc" }, mayFail: "p reads the system clipboard asynchronously and applies the text with SetText after the key" },
  { name: "09-toggle-case", steps: ["hello", ESC, "0~~"], expect: { text: "HEllo" } },
  { name: "10-visual-delete", steps: ["hello world", ESC, "0vlld"], expect: { text: "lo world" } },
  { name: "11-vim-off", steps: ["/vim", ENTER, "abc", ESC, "0x"], expect: { text: "abc0x" }, mayFail: "needs the slash popover to run /vim on Enter" },
  { name: "12-enter-submits", steps: ["hi", ESC, ENTER], expect: { submitted: "hi" } },
  { name: "13-escape-once", scene: "streaming", steps: ["hi", ESC], expect: { absent: "Interrupted" } },
  { name: "14-escape-twice", scene: "streaming", steps: ["hi", ESC, ESC], expect: { contains: "Interrupted" } },
]

const TAP = { t: 0.3, type: "tap", key: "prompt" }
const EVERY = 0.06
const GAP = 0.25

function toEvents(steps) {
  const events = [TAP]
  let t = 0.6
  for (const step of steps) {
    if (typeof step === "string") {
      events.push({ t: round(t), type: "type", text: step, every: EVERY })
      t += step.length * EVERY + GAP
    } else {
      const { key, shift } = step
      events.push({ t: round(t), type: "key", name: key, ...(shift ? { shift: true } : {}) })
      t += GAP
    }
  }
  return { events, end: t }
}

const round = (n) => Number(n.toFixed(3))
const index = []
for (const { name, scene = "session", steps, expect, mayFail } of scenarios) {
  const { events, end } = toEvents(steps)
  writeFileSync(new URL(`scripts/${name}.json`, import.meta.url), JSON.stringify({ events }, null, 1) + "\n")
  index.push({ name, scene, at: round(end + 1.5), expect, ...(mayFail ? { mayFail } : {}) })
}
writeFileSync(new URL("scenarios.json", import.meta.url), JSON.stringify(index, null, 1) + "\n")
console.log(`${index.length} scenarios written`)
