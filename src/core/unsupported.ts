import type { Key, Mode } from "./ports"

/** What to do with a key typed outside insert mode. */
export type Verdict =
  | { kind: "forward" }
  /** The key is consumed. `cancel` also drops what the engine had pending (an operator, a count, a prefix). */
  | { kind: "discard"; cancel: boolean; message?: string }
  /** `ZZ` in normal mode: write and quit, which in a prompt is sending it. */
  | { kind: "submit" }

const FORWARD: Verdict = { kind: "forward" }
/** Commands whose next key is an argument, such as a character or a register name. */
const ARGUMENT_COMMANDS = new Set(["f", "F", "t", "T", "r", "m", "'", "`", '"', "@", "q"])
const OPERATORS = new Set(["d", "y", "c", "<", ">"])
/** `g` operators that take a motion, so `i` and `a` after them start a text object. */
const G_OPERATORS = new Set(["U", "u", "~", "?", "q", "w", "@"])

type State = "command" | "argument" | "g" | "skip"

/**
 * Finds the `z` and `Z` commands, which only scroll, fold or quit and mean nothing in a prompt, so they are dropped
 * with their second key instead of half-running. The exception is `ZZ` in normal mode, which sends the prompt.
 *
 * It tracks just enough of Vim's grammar to know which keys start a command and which are arguments (`fz`, `"z`).
 */
export class UnsupportedFilter {
  private state: State = "command"
  private operator = false
  private prefix = ""

  /** Whether a swallow is going, so the engine must not be asked about idleness. */
  get busy(): boolean {
    return this.state === "skip"
  }

  /** The engine finished or dropped its sequence. A swallow in progress is kept. */
  reset() {
    if (!this.busy) this.clear()
  }

  clear() {
    this.state = "command"
    this.operator = false
    this.prefix = ""
  }

  feed(key: Key, mode: Mode): Verdict {
    if (mode === "insert") {
      this.clear()
      return FORWARD
    }
    if (key.key === "Escape") return this.escape()
    switch (this.state) {
      case "argument":
        return this.forward()
      case "g":
        return this.afterG(key.key, mode)
      case "skip":
        return this.afterSkipped(key.key, mode)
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
    if (key === "z" || key === "Z") return this.skip(key)
    if (key === "g") this.state = "g"
    else if (this.startsArgument(key, mode)) this.state = "argument"
    else if (mode === "normal" && OPERATORS.has(key)) this.operator = true
    return FORWARD
  }

  private startsArgument(key: string, mode: Mode): boolean {
    const textObject = (key === "i" || key === "a") && (mode !== "normal" || this.operator)
    return ARGUMENT_COMMANDS.has(key) || textObject
  }

  /** A discarded key never reaches the engine, so what it had pending is cancelled. */
  private skip(key: string): Verdict {
    this.state = "skip"
    this.prefix = key
    return { kind: "discard", cancel: true }
  }

  /** The engine runs the `g` command itself. An operator is remembered so `i` and `a` start a text object. */
  private afterG(key: string, mode: Mode): Verdict {
    this.clear()
    this.operator = mode === "normal" && G_OPERATORS.has(key)
    return FORWARD
  }

  private afterSkipped(key: string, mode: Mode): Verdict {
    if (this.prefix === "Z" && key === "Z" && mode === "normal") {
      this.clear()
      return { kind: "submit" }
    }
    const message = `Not supported: ${this.prefix}${key}`
    this.clear()
    return { kind: "discard", cancel: false, message }
  }
}
