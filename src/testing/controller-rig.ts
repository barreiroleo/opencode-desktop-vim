import { GuardedEngine } from "../core/guard"
import { KeyController } from "../core/key-controller"
import { FakeClipboard, FakeOverlay, parseKeys } from "./fakes"
import { HostModel } from "./host-model"
import { cmvimFactory, flush, type Rig, type RigOptions } from "./rig"

/** Late edits take one more tick than the engine's clipboard read. */
const TICKS = 10

export interface ControllerRig extends Rig<HostModel> {
  controller: KeyController
}

/**
 * The engine behind a KeyController, typed into a model of the Rune composer. Keys the controller passes in
 * insert mode are typed natively by the model, each run one coalesced undo step, like the host does.
 */
export function createControllerRig(text = "", options: RigOptions & { guarded?: boolean } = {}): ControllerRig {
  const host = new HostModel(text, options.cursor ?? 0)
  const clipboard = new FakeClipboard()
  const overlay = new FakeOverlay()
  const inner = (options.engine ?? cmvimFactory)({ clipboard, overlay, defaultMode: options.mode ?? "normal", onMessage: options.onMessage })
  // The guard is what the plugin wraps the engine in, and it owns native selections.
  const engine = options.guarded ? new GuardedEngine({ inner, clipboard }) : inner
  const controller = new KeyController({ engine, onDeferred: (result) => host.apply(result) })
  const passed: string[] = []
  const press = async (sequence: string) => {
    for (const key of parseKeys(sequence)) {
      const insert = engine.mode() === "insert"
      const result = controller.onKey(key, host.view())
      host.apply(result)
      if (!result.consume && insert) host.nativeKey(key)
      else if (!result.consume) passed.push(key.key)
      await flush(TICKS)
    }
  }
  return { engine, host, clipboard, overlay, passed, press, controller }
}
