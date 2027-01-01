import type { ComposerDecorationRange, ComposerDecorations } from "./key-result"
import type { Span } from "./ports"
import type { StatusMode } from "./status"
import { YANK_FLASH_MS, type Schedule } from "./yank-flash"

/** What a key wants painted, as real UTF-16 ranges. */
export interface DecorationWish {
  mode: StatusMode
  visual: readonly Span[]
  yank: readonly Span[]
  /** The matches of the current search. Absent means none. */
  search?: readonly Span[]
}

const range = (kind: ComposerDecorationRange["kind"]) => ([start, end]: Span): ComposerDecorationRange => ({ start, end, kind })

/** Search ranges come first so the selection and the yank flash, which come later, are painted over them. */
function build({ mode, visual, yank, search = [] }: DecorationWish): ComposerDecorations {
  const ranges = [...search.map(range("search")), ...visual.map(range("visual")), ...yank.map(range("yank"))]
  const decor: ComposerDecorations = {}
  if (mode === "normal" || mode === "visual-block") decor.block = true
  if (mode === "replace") decor.underline = true
  if (ranges.length) decor.ranges = ranges
  return decor
}

const same = (a: ComposerDecorations | undefined, b: ComposerDecorations) => a !== undefined && JSON.stringify(a) === JSON.stringify(b)

const defaultSchedule: Schedule = (fn, ms) => {
  const timer = setTimeout(fn, ms)
  return () => clearTimeout(timer)
}

/**
 * Remembers what the host paints so each key only sends a change (an absent `decor` leaves it as is), and ends the
 * yank flash on a timer. `push` is the only way to reach the host outside a key.
 *
 * Invariants:
 * - The host starts with nothing painted, and `clear` leaves nothing painted.
 * - Every `update`, `clear` and `invalidate` cancels the pending paint, so a timer that fires is always for the latest paint.
 * - The host drops what it paints whenever the text changes. After `invalidate` the next `update` always answers.
 */
export class Decorations {
  /** Undefined when the host may have dropped it, so nothing is known to be painted. */
  private shown: ComposerDecorations | undefined = {}
  private cancel: (() => void) | undefined
  private generation = 0

  constructor(
    private readonly push: (decor: ComposerDecorations) => void,
    private readonly schedule: Schedule = defaultSchedule,
  ) {}

  /** Records what a key leaves painted. Answers with it for the key's result, or undefined when the host already shows it. */
  update(wish: DecorationWish): ComposerDecorations | undefined {
    this.stop()
    const decor = build(wish)
    if (wish.yank.length) this.paintLater(build({ ...wish, yank: [] }), YANK_FLASH_MS)
    if (same(this.shown, decor)) return undefined
    this.shown = decor
    return decor
  }

  /** Paints this outside a key, such as the caret block when the composer gains focus. */
  show(wish: DecorationWish) {
    const decor = this.update(wish)
    if (decor) this.push(decor)
  }

  /** The text changed or may have, so the host may have dropped what it paints. Nothing to do while nothing is painted. */
  invalidate() {
    if (this.shown === undefined || same(this.shown, {})) return
    this.stop()
    this.shown = undefined
  }

  /** Removes everything, for the host to show nothing at all. */
  clear() {
    this.stop()
    if (same(this.shown, {})) return
    this.shown = {}
    this.push({})
  }

  /** Paints after a key the host lets through, because the host discards what a handler writes when it passes. */
  showAfterKey(decor: ComposerDecorations) {
    this.stop()
    this.shown = undefined
    this.paintLater(decor, 0)
  }

  private paintLater(decor: ComposerDecorations, ms: number) {
    const token = this.generation
    this.cancel = this.schedule(() => {
      if (token !== this.generation) return
      this.cancel = undefined
      this.shown = decor
      this.push(decor)
    }, ms)
  }

  private stop() {
    this.generation++
    this.cancel?.()
    this.cancel = undefined
  }
}
