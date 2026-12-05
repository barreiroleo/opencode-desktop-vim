import { BaseSequencer, type TestSpecification } from "vitest/node"
import { defineConfig } from "vitest/config"

/** Files by name, with the ones that restart the app for other plugin options last. */
class OrderedSequencer extends BaseSequencer {
  override async sort(files: TestSpecification[]) {
    const rank = (file: TestSpecification) => (file.moduleId.includes(".options.") ? 1 : 0)
    return [...files].sort((a, b) => rank(a) - rank(b) || a.moduleId.localeCompare(b.moduleId))
  }
}

// One app, one process, one file at a time. The app takes minutes to prepare and files share it.
export default defineConfig({
  test: {
    root: ".",
    include: ["e2e/tests/**/*.test.ts"],
    environment: "node",
    globalSetup: ["e2e/global-setup.ts"],
    setupFiles: ["e2e/hooks.ts"],
    pool: "forks",
    poolOptions: { forks: { singleFork: true } },
    isolate: false,
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 240_000,
    sequence: { sequencer: OrderedSequencer },
  },
})
