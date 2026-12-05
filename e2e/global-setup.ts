import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { TestProject } from "vitest/node"
import { assertPortsFree } from "./support/app.ts"
import { ARTIFACTS, CDP_PORT, RENDERER_PORT, openCodeSource } from "./support/env.ts"
import { buildPluginCopy } from "./support/plugin-build.ts"
import { stopRun, waitForPortFree } from "./support/processes.ts"

/**
 * Runs once per `npm run e2e`. Fails fast on a missing OpenCode checkout or a busy port, builds the plugin into a temp
 * copy, and on the way out stops whatever the run started, however the tests ended.
 */
export default async function setup(project: TestProject) {
  openCodeSource()
  await assertPortsFree()

  const root = mkdtempSync(join(tmpdir(), "opencode-vim-e2e-"))
  const pluginDir = join(root, "plugin")
  rmSync(ARTIFACTS, { recursive: true, force: true })
  mkdirSync(ARTIFACTS, { recursive: true })
  buildPluginCopy(pluginDir)
  project.provide("e2e", { root, pluginDir })

  return async () => {
    await stopRun(root)
    for (const port of [CDP_PORT, RENDERER_PORT]) await waitForPortFree(port)
    rmSync(root, { recursive: true, force: true })
  }
}
