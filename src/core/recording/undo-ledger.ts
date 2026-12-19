import type { ShadowState } from "./shadow"

/** How many states of the history are kept. Prompts are short, so this is more than a session needs. */
const MAX_STATES = 500

interface Undone {
  from: number
  to: number
  starts: number[]
}

/** What an undo or redo did: how many native steps it takes and the state the composer ends in, if known. */
export interface Travel {
  steps: number
  state: ShadowState | undefined
}

/**
 * The plugin's model of the host's native undo history, built from `UndoDepth` alone.
 *
 * - `states[d]` is the composer state seen when the history was `d` steps deep. It is recorded at the start of
 *   every key, so after any undo the state to restore is known. Text typed natively is one coalesced step, and its
 *   state keeps being overwritten until the next step, so `states[d]` is always the state before that step.
 * - `starts` holds the depths at which a change or an insert session began. `u` goes back to the latest start
 *   below the current depth, so a change and the text typed after it are reverted together, however many native
 *   steps they took. Without a start it goes back one step.
 * - `undone` remembers what each undo did, so `redo` repeats exactly those steps. Anything that edits text
 *   behind the plugin's back (typing, the app's own undo) makes the history unknown and clears it.
 */
export class UndoLedger {
  private readonly states = new Map<number, ShadowState>()
  private starts: number[] = []
  private undone: Undone[] = []
  depth = 0

  /** A key begins with the history `depth` steps deep and the composer in `state`. */
  begin(depth: number, state: ShadowState, external: boolean) {
    this.depth = depth
    if (external) this.undone = []
    this.record(depth, state)
  }

  /** The current key changed text, or began an insert session, at `depth`. */
  markChange(depth: number) {
    this.starts = this.starts.filter((start) => start < depth)
    this.starts.push(depth)
    this.undone = []
  }

  /** A run of replaces became one native step. */
  stepped(state: ShadowState) {
    this.depth++
    this.record(this.depth, state)
    this.undone = []
  }

  undo(): Travel | undefined {
    if (this.depth <= 0) return undefined
    this.starts = this.starts.filter((start) => start < this.depth)
    const popped = this.starts.pop()
    const to = Math.max(0, Math.min(popped ?? this.depth - 1, this.depth - 1))
    this.undone.push({ from: this.depth, to, starts: popped === undefined ? [] : [popped] })
    return this.travel(to)
  }

  redo(): Travel | undefined {
    const entry = this.undone.pop()
    if (!entry) return undefined
    this.starts.push(...entry.starts)
    return this.travel(entry.from)
  }

  private travel(to: number): Travel {
    const steps = Math.abs(this.depth - to)
    this.depth = to
    return { steps, state: this.states.get(to) }
  }

  private record(depth: number, state: ShadowState) {
    this.states.delete(depth)
    this.states.set(depth, state)
    if (this.states.size > MAX_STATES) this.states.delete(this.states.keys().next().value!)
  }
}
