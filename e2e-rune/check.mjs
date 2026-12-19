// Checks a --tree dump against a scenario's expectation. Usage: node e2e-rune/check.mjs <tree.json> <scenario name>
// Prints PASS or FAIL with the prompt's text, and exits 0 or 1.
import { readFileSync } from "node:fs"

const [treePath, name] = process.argv.slice(2)
const tree = JSON.parse(readFileSync(treePath, "utf8"))
const scenario = JSON.parse(readFileSync(new URL("scenarios.json", import.meta.url), "utf8")).find((s) => s.name === name)
if (!scenario) throw new Error(`unknown scenario ${name}`)

const elements = tree.elements ?? []
const prompt = elements.find((e) => e.key === "prompt" && e.role === "textbox")
const text = prompt?.text ?? ""
const others = elements.filter((e) => e !== prompt && typeof e.text === "string").map((e) => e.text)
const shows = (needle) => others.some((t) => t.includes(needle))

// The command line elements. Their keys end with `cmdline-before`, `cmdline-caret` and `cmdline-message`; the host
// prefixes them with `js:opencode-desktop-vim:slot:composer.before:cmdline:` (or `slot:window.bottom:statusbar` with statusBar).
const piece = (name) => elements.find((e) => typeof e.key === "string" && e.key.includes(`cmdline-${name}`))
const anyBar = elements.some((e) => typeof e.key === "string" && /cmdline-(before|caret|after|message)/.test(e.key))

const { text: want, contains, absent, submitted, bar, barMessage, noBar, noBarMessage } = scenario.expect
const checks = [
  want !== undefined && text === want,
  contains !== undefined && shows(contains),
  absent !== undefined && !shows(absent),
  submitted !== undefined && text === "" && shows(submitted),
  bar !== undefined && piece("before")?.text === bar && piece("caret") !== undefined,
  barMessage !== undefined && (piece("message")?.text ?? "").includes(barMessage),
  noBar !== undefined && !anyBar,
  noBarMessage !== undefined && !(piece("message")?.text ?? "").includes(noBarMessage),
].filter((_, i) => [want, contains, absent, submitted, bar, barMessage, noBar, noBarMessage][i] !== undefined)

const ok = checks.every(Boolean)
console.log(`${ok ? "PASS" : "FAIL"} ${name} prompt=${JSON.stringify(text)} expected=${JSON.stringify(scenario.expect)}`)
process.exit(ok ? 0 : 1)
