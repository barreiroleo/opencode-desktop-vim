import { createControllerRig } from "./controller-rig"
import { createRig, type Rig, type RigOptions } from "./rig"
import type { Snapshot } from "../core/ports"

/** What every path's host can tell: the text and the caret, and the commands the engine sent the app. */
export interface ReadableHost {
  snapshot(): Snapshot
  readonly real: string
  readonly commands: readonly string[]
}

export type MakeRig = (text?: string, options?: RigOptions) => Rig<ReadableHost>

/** The two ways an engine is driven: straight over a host, and behind the KeyController over a model of the Rune composer. */
export const PATHS: ReadonlyArray<readonly [name: string, make: MakeRig]> = [
  ["engine", createRig],
  ["key controller", createControllerRig],
]
