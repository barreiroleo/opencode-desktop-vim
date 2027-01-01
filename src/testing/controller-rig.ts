import { GuardedEngine } from "../core/guard"
import { KeyController } from "../core/key-controller"
import type { ComposerDecorations } from "../core/key-result"
import { FakeClipboard, FakeOverlay, parseKeys } from "./fakes"
import { HostModel } from "./host-model"
import { cmvimFactory, flush, type Rig, type RigOptions } from "./rig"

/** Late edits take one more tick than the engine's clipboard read. */
const TICKS = 10

/** A host that paints decorations: what it shows now, and the timer of the yank flash that a test fires by hand. */
export interface DecorModel {
  /** What the host paints now. A key's `decor` and a push both replace it. */
  shown: ComposerDecorations
  /** What came outside a key. */
  pushed: ComposerDecorations[]
  /** Whether a flash end or a paint after a passed key is waiting. */
  pending(): boolean
  /** Runs the waiting paint now. */
  fire(): void
}

export interface ControllerRig extends Rig<HostModel> {
  controller: KeyController
  decor: DecorModel
}

/**
 * The engine behind a KeyController, typed into a model of the Rune composer. Keys the controller passes in
 * insert mode are typed natively by the model, each run one coalesced undo step, like the host does.
 */
export function createControllerRig(text = "", options: RigOptions & { guarded?: boolean; decorations?: { yankFlash: boolean } } = {}): ControllerRig {
  const host = new HostModel(text, options.cursor ?? 0)
  const clipboard = new FakeClipboard()
  const overlay = new FakeOverlay()
  const inner = (options.engine ?? cmvimFactory)({ clipboard, overlay, defaultMode: options.mode ?? "normal", onMessage: options.onMessage })
  // The guard is what the plugin wraps the engine in, and it owns native selections.
  const engine = options.guarded ? new GuardedEngine({ inner, clipboard }) : inner
  const decor = decorModel()
  const decorations = options.decorations && { push: decor.push, schedule: decor.schedule, yankFlash: options.decorations.yankFlash }
  // The Rune host drops every decoration when the text changes, before it paints the `decor` of the same result.
  host.onTextChange = () => (decor.model.shown = {})
  const controller = new KeyController({ engine, onDeferred: (result) => host.apply(result), decorations })
  const passed: string[] = []
  const press = async (sequence: string) => {
    for (const key of parseKeys(sequence)) {
      const insert = engine.mode() === "insert"
      const result = controller.onKey(key, host.view())
      host.apply(result)
      if (result.consume && result.decor) decor.model.shown = result.decor
      if (!result.consume && insert) host.nativeKey(key)
      else if (!result.consume) passed.push(key.key)
      await flush(TICKS)
    }
  }
  return { engine, host, clipboard, overlay, passed, press, controller, decor: decor.model }
}

function decorModel() {
  let timer: (() => void) | undefined
  const model: DecorModel = {
    shown: {},
    pushed: [],
    pending: () => timer !== undefined,
    fire: () => {
      const fn = timer
      timer = undefined
      fn?.()
    },
  }
  return {
    model,
    push: (decor: ComposerDecorations) => {
      model.shown = decor
      model.pushed.push(decor)
    },
    // A cancelled timer never fires, as clearTimeout does.
    schedule: (fn: () => void) => {
      timer = fn
      return () => {
        if (timer === fn) timer = undefined
      }
    },
  }
}
