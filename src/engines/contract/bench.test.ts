import { describe, it } from "vitest"
import { parseKeys } from "../../testing/fakes"
import { createRig, type EngineId } from "../../testing/rig"

// Puts read the clipboard asynchronously, which this synchronous loop cannot wait for, so they are not measured.
// Not part of the normal run. `BENCH=1 npx vitest run src/engines/contract/bench.test.ts` prints microseconds per key.
const LINE = "the quick brown fox jumps over lazy dogs now."
const TEXT = Array.from({ length: 44 }, (_, i) => `${LINE} ${i}`.slice(0, 50)).join("\n")

const SCENARIOS: Array<[label: string, keys: string, repetitions: number]> = [
  ["motions wjbkw$0", "wjbkw$0", 400],
  ["edit x", "x", 400],
  ["cw+typing", "cwab<Esc>", 200],
  ["dot repeat", "cwX<Esc>j.", 100],
]

function microsecondsPerKey(engine: EngineId, keys: string, repetitions: number): number {
  const rig = createRig(TEXT, { engine })
  const parsed = parseKeys(keys)
  const press = () => {
    for (const key of parsed) {
      const insert = rig.engine.mode() === "insert"
      const { consumed } = rig.engine.handleKey(key, rig.host)
      if (!consumed && insert) rig.host.type(key.key)
    }
  }
  for (let i = 0; i < 20; i++) press()
  const start = performance.now()
  for (let i = 0; i < repetitions; i++) press()
  return ((performance.now() - start) * 1000) / (repetitions * parsed.length)
}

describe.skipIf(!process.env.BENCH)("engine speed", () => {
  it("prints the cost per key", () => {
    const rows = SCENARIOS.map(([label, keys, repetitions]) => {
      const vimee = microsecondsPerKey("vimee", keys, repetitions)
      const cmvim = microsecondsPerKey("cmvim", keys, repetitions)
      return `${label.padEnd(18)} vimee ${vimee.toFixed(1)} us/key   cmvim ${cmvim.toFixed(1)} us/key   ratio ${(cmvim / vimee).toFixed(2)}`
    })
    console.log(["text length " + TEXT.length, ...rows].join("\n"))
  }, 120000)
})
