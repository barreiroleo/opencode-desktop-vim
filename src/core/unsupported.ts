import type { Feature, Key, Mode } from "./ports"

/** What to do with a key typed outside insert mode. */
export type Verdict =
  | { kind: "forward" }
  /** The key is consumed. `cancel` also drops what the engine had pending (an operator, a count, a prefix). */
  | { kind: "discard"; cancel: boolean; message?: string }

const FORWARD: Verdict = { kind: "forward" }
/** The feature behind each key that opens a command line. */
const CMDLINE_FEATURES: Record<string, Feature> = { ":": "commandLine", "/": "search", "?": "search" }
/** Commands whose next key is an argument, such as a character or a register name. */
const ARGUMENT_COMMANDS = new Set(["f", "F", "t", "T", "r", "m", "'", "`", '"', "@", "q"])
const OPERATORS = new Set(["d", "y", "c", "<", ">"])
/** `g` operators that take a motion. Without support, the motion must be dropped with them. */
const G_OPERATORS = new Set(["U", "u", "~", "?", "q", "w", "@"])
/** The only `g` command an engine without `gCommands` implements. */
const BASIC_G = new Set(["g"])
const MOTION_PREFIXES = new Set(["i", "a", "f", "F", "t", "T", "g", "'", "`"])
const isDigit = (key: string) => /^[0-9]$/.test(key)

type State = "command" | "argument" | "g" | "skip" | "motion" | "motion-argument" | "cmdline"

/**
 * Finds the key sequences the engine does not implement, so they are dropped whole instead of half-running:
 * `:`, `/` and `?` swallow everything up to Enter or Esc, `g` discards its second key (and the motion of an
 * operator like `gU`), and `z` and `Z` discard the key after them. Features the engine declares are not filtered.
 *
 * It tracks just enough of Vim's grammar to know which keys start a command and which are arguments (`fg`, `"g`).
 */
export class UnsupportedFilter {
  private state: State = "command"
  private operator = false
  private line = ""

  constructor(private readonly supports: (feature: Feature) => boolean = () => false) {}

  /** Typed text of a command line being swallowed, e.g. `:s/foo`. Empty when none is. */
  get commandLine(): string {
    return this.state === "cmdline" ? this.line : ""
  }

  /** Whether a swallow is going, so the engine must not be asked about idleness. */
  get busy(): boolean {
    return this.state === "cmdline" || this.state === "skip" || this.state === "motion" || this.state === "motion-argument"
  }

  /** The engine finished or dropped its sequence. A swallow in progress is kept. */
  reset() {
    if (!this.busy) this.clear()
  }

  clear() {
    this.state = "command"
    this.operator = false
    this.line = ""
  }

  feed(key: Key, mode: Mode): Verdict {
    if (mode === "insert") {
      this.clear()
      return FORWARD
    }
    if (this.state === "cmdline") return this.inCommandLine(key)
    if (key.key === "Escape") return this.escape()
    switch (this.state) {
      case "argument":
        return this.forward()
      case "g":
        return this.afterG(key.key, mode)
      case "skip":
        return this.afterSkipped(key.key)
      case "motion":
      case "motion-argument":
        return this.inMotion(key.key)
      default:
        return this.command(key.key, mode)
    }
  }

  private forward(): Verdict {
    this.clear()
    return FORWARD
  }

  private escape(): Verdict {
    const swallowing = this.busy
    this.clear()
    return swallowing ? { kind: "discard", cancel: false } : FORWARD
  }

  private command(key: string, mode: Mode): Verdict {
    const feature = CMDLINE_FEATURES[key]
    if (feature && !this.supports(feature)) return this.begin("cmdline", key, true)
    if (key === "z" || key === "Z") return this.begin("skip", key, true)
    if (key === "g") return this.begin("g", key, false)
    const textObject = (key === "i" || key === "a") && (mode !== "normal" || this.operator)
    if (ARGUMENT_COMMANDS.has(key) || textObject) this.state = "argument"
    else if (mode === "normal" && OPERATORS.has(key)) this.operator = true
    return FORWARD
  }

  /** Enters a state. A discarded key never reaches the engine, so what it had pending is cancelled. */
  private begin(state: State, key: string, discard: boolean): Verdict {
    this.state = state
    this.line = key
    return discard ? { kind: "discard", cancel: true } : FORWARD
  }

  private inCommandLine(key: Key): Verdict {
    if (key.key === "Enter") {
      this.clear()
      return { kind: "discard", cancel: false, message: "Command line is not supported" }
    }
    if (key.key === "Escape") this.clear()
    else if (key.key === "Backspace") this.backspace()
    else if ([...key.key].length === 1) this.line += key.key
    return { kind: "discard", cancel: false }
  }

  /** Backspace on an empty line closes it, like Vim. */
  private backspace() {
    if (this.line.length > 1) this.line = this.line.slice(0, -1)
    else this.clear()
  }

  private afterG(key: string, mode: Mode): Verdict {
    // In visual mode the operator applies to the selection, so no motion follows.
    const motion = mode === "normal" && G_OPERATORS.has(key)
    if (this.supports("gCommands")) return this.afterSupportedG(motion)
    if (BASIC_G.has(key)) return this.forward()
    this.clear()
    if (motion) this.state = "motion"
    return { kind: "discard", cancel: true, message: `Not supported: g${key}` }
  }

  /** The engine runs the `g` command itself. An operator is remembered so `i` and `a` start a text object. */
  private afterSupportedG(operator: boolean): Verdict {
    this.clear()
    this.operator = operator
    return FORWARD
  }

  private afterSkipped(key: string): Verdict {
    const message = `Not supported: ${this.line}${key}`
    this.clear()
    return { kind: "discard", cancel: false, message }
  }

  /** The motion of an unsupported `g` operator: a count, a prefix and its argument, or a single key. */
  private inMotion(key: string): Verdict {
    if (this.state === "motion-argument") this.clear()
    else if (MOTION_PREFIXES.has(key)) this.state = "motion-argument"
    else if (!isDigit(key)) this.clear()
    return { kind: "discard", cancel: false }
  }
}
