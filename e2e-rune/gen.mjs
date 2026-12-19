// Writes e2e-rune/scripts/*.json (headless scripts of opencode-desktop) and e2e-rune/scenarios.json (what each must leave).
// Run: node e2e-rune/gen.mjs
//
// A step is a string typed one key at a time, or {key, shift?} for one named key. The composer starts in insert mode,
// so typed text goes in natively and `ESC` enters normal mode. Expectations:
//   {text}          the prompt's text is exactly this
//   {contains}      some element outside the prompt shows this text
//   {absent}        no element shows it
//   {submitted}     the prompt is empty and the sent text is on screen
//   {bar}           the command line element (`cmdline-before`) shows exactly this, and its caret element exists
//   {barMessage}    the message element (`cmdline-message`) contains this
//   {noBar}         no element of the command line exists
//   {noBarMessage}  the message element is absent or does not contain this
// `host` names the contract a scenario needs (default 1.23). A 1.24 host paints decorations, so a yank leaves no note.
// `settle` is the seconds to wait after the last key (default 1.5). Messages fade after 2 s, so those use less.
// `mayFail` marks the ones that depend on host behaviour the plugin cannot control (see README.md).
import { writeFileSync } from "node:fs"

const ESC = { key: "Escape" }
const ENTER = { key: "Enter" }
const SHIFT_ENTER = { key: "Enter", shift: true }
const SHIFT_LEFT = { key: "Left", shift: true }
const CTRL_V = { key: "v", ctrl: true }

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
  { name: "15-backward-visual", steps: ["hello world", ESC, "$vhd"], expect: { text: "hello wor" } },
  { name: "16-native-backward-selection", steps: ["abcdef", ESC, SHIFT_LEFT, SHIFT_LEFT, "d"], expect: { text: "abcf" } },
  { name: "17-zz-submits", steps: ["hi", ESC, "ZZ"], expect: { submitted: "hi" } },
  { name: "18-colon-w-submits", steps: ["hi", ESC, ":w", ENTER], expect: { submitted: "hi" } },
  { name: "19-put-undo-one-step", steps: ["abc", ESC, "yyp", "u"], expect: { text: "abc" }, mayFail: "p reads the clipboard asynchronously and applies the text with ReplaceRanges" },
  { name: "20-history-prev", steps: ["one", ESC, ENTER, "itwo", ESC, ENTER, "k"], expect: { text: "two" }, mayFail: "depends on the headless history store" },
  { name: "21-history-prev-twice", steps: ["one", ESC, ENTER, "itwo", ESC, ENTER, "kk"], expect: { text: "one" }, mayFail: "depends on the headless history store" },
  { name: "22-history-next", steps: ["one", ESC, ENTER, "itwo", ESC, ENTER, "kkj"], expect: { text: "two" }, mayFail: "depends on the headless history store" },
  { name: "23-pill-x", steps: ["@", ENTER, "there", ESC, "0x"], expect: { text: " there" } },
  { name: "24-pill-dw", steps: ["@", ENTER, "there", ESC, "0dw"], expect: { text: "there" } },
  { name: "25-popover-enter-accepts", steps: ["hi @", ENTER], expect: { text: "hi @opencode " } },
  { name: "26-ex-substitute", steps: ["foo foo", ESC, ":s/foo/bar/", ENTER], expect: { text: "bar foo" } },
  { name: "27-ex-substitute-global", steps: ["a", SHIFT_ENTER, "ba", SHIFT_ENTER, "c", ESC, ":%s/a/b/g", ENTER], expect: { text: "b\nbb\nc" } },
  { name: "28-ex-delete-line", steps: ["l1", SHIFT_ENTER, "l2", SHIFT_ENTER, "l3", ESC, ":2d", ENTER], expect: { text: "l1\nl3" } },
  { name: "29-search-delete", steps: ["ab foo cd foo", ESC, "0/foo", ENTER, "x"], expect: { text: "ab oo cd foo" } },
  { name: "30-search-backward", steps: ["foo bar foo baz", ESC, "$?foo", ENTER, "x"], expect: { text: "foo bar oo baz" } },
  { name: "31-search-next", steps: ["x foo foo foo", ESC, "0/foo", ENTER, "nx"], expect: { text: "x foo oo foo" } },
  { name: "32-search-previous", steps: ["x foo foo foo", ESC, "0/foo", ENTER, "nNx"], expect: { text: "x oo foo foo" } },
  { name: "33-star", steps: ["foo bar foo", ESC, "0*x"], expect: { text: "foo bar oo" } },
  { name: "34-hash", steps: ["foo bar foo", ESC, "$#x"], expect: { text: "oo bar foo" } },
  { name: "35-noh", steps: ["foo foo", ESC, "0/foo", ENTER, ":noh", ENTER, "x"], expect: { text: "foo oo" } },
  { name: "36-cmdline-visible", steps: ["hi", ESC, ":s/fo"], expect: { bar: ":s/fo" } },
  { name: "37-cmdline-esc-hides", steps: ["hi", ESC, ":s/fo", ESC], expect: { noBar: true } },
  { name: "38-cmdline-idle-hidden", steps: ["hi", ESC, "0x"], expect: { noBar: true } },
  { name: "39-pattern-not-found", steps: ["hi", ESC, "/zzz", ENTER], expect: { barMessage: "Pattern not found" }, settle: 0.6 },
  { name: "40-empty-colon-enter", steps: ["hi", ESC, ":", ENTER], expect: { text: "hi", noBar: true }, settle: 0.6 },
  { name: "41-search-count", steps: ["a foo b", SHIFT_ENTER, "foo c", ESC, "gg0/foo", ENTER], expect: { barMessage: "/foo [1/2]" }, settle: 0.6 },
  { name: "42-search-wrap", steps: ["a foo b", SHIFT_ENTER, "foo c", ESC, "gg0/foo", ENTER, "nn"], expect: { barMessage: "/foo W [1/2]" }, settle: 0.6 },
  { name: "43-search-backward-wrap", steps: ["a foo b", SHIFT_ENTER, "foo c", ESC, "gg0?foo", ENTER], expect: { barMessage: "?foo W [2/2]" }, settle: 0.6 },
  { name: "44-yank-flash-chars", host: "1.24", steps: ["hello world", ESC, "0yw"], expect: { text: "hello world", noBarMessage: "yanked" }, settle: 0.1 },
  { name: "45-yank-flash-lines", host: "1.24", steps: ["a", SHIFT_ENTER, "b", SHIFT_ENTER, "c", ESC, "ggyj"], expect: { text: "a\nb\nc", noBarMessage: "yanked" }, settle: 0.1 },
  { name: "46-visual-line-delete", steps: ["one", SHIFT_ENTER, "two", SHIFT_ENTER, "three", ESC, "ggVjd"], expect: { text: "three" } },
  { name: "47-visual-line-keeps-selection", steps: ["one", SHIFT_ENTER, "two", SHIFT_ENTER, "three", ESC, "ggVjjkd"], expect: { text: "three" } },
  { name: "48-visual-backward-extend", steps: ["hello world", ESC, "$vhhd"], expect: { text: "hello wo" } },
  { name: "49-visual-charwise-lines", steps: ["ab", SHIFT_ENTER, "cd", ESC, "ggvjd"], expect: { text: "d" } },
  { name: "50-visual-block-delete", host: "1.24", steps: ["abcd", SHIFT_ENTER, "efgh", ESC, "gg0", CTRL_V, "ljd"], expect: { text: "cd\ngh" } },
  { name: "51-visual-block-insert", host: "1.24", steps: ["abcd", SHIFT_ENTER, "efgh", ESC, "gg0", CTRL_V, "jIX", ESC], expect: { text: "Xabcd\nXefgh" } },
  { name: "52-visual-block-append", host: "1.24", steps: ["abcd", SHIFT_ENTER, "efgh", ESC, "gg0l", CTRL_V, "jAX", ESC], expect: { text: "abXcd\nefXgh" } },
  { name: "53-visual-block-painted", host: "1.24", steps: ["abcd", SHIFT_ENTER, "efgh", ESC, "gg0", CTRL_V, "lj"], expect: { text: "abcd\nefgh" }, settle: 0.3 },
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
      const { key, shift, ctrl } = step
      events.push({ t: round(t), type: "key", name: key, ...(shift ? { shift: true } : {}), ...(ctrl ? { ctrl: true } : {}) })
      t += GAP
    }
  }
  return { events, end: t }
}

const round = (n) => Number(n.toFixed(3))
const index = []
for (const { name, scene = "session", host, steps, expect, mayFail, settle = 1.5 } of scenarios) {
  const { events, end } = toEvents(steps)
  writeFileSync(new URL(`scripts/${name}.json`, import.meta.url), JSON.stringify({ events }, null, 1) + "\n")
  index.push({ name, scene, at: round(end + settle), expect, ...(host ? { host } : {}), ...(mayFail ? { mayFail } : {}) })
}
writeFileSync(new URL("scenarios.json", import.meta.url), JSON.stringify(index, null, 1) + "\n")
console.log(`${index.length} scenarios written`)
