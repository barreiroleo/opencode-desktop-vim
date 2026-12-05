import { existsSync } from "node:fs"
import { join } from "node:path"

export const REPO = join(import.meta.dirname, "../..")
export const ARTIFACTS = join(REPO, "e2e/artifacts")
export const CDP_PORT = Number(process.env.OPENCODE_E2E_CDP_PORT ?? 9333)
/** The dev build serves its renderer here and offers no way to change it. */
export const RENDERER_PORT = 5173

/** The OpenCode checkout whose Desktop dev build hosts the plugin. Fails with the setup steps when it is missing. */
export function openCodeSource(): string {
  const src = process.env.OPENCODE_SRC
  const help = "Clone tag v2.4.3 of the OpenCode repository, run `bun install` in it, and set OPENCODE_SRC to its path. See docs/desktop-host.md."
  if (!src) throw new Error(`OPENCODE_SRC is not set. ${help}`)
  if (!existsSync(join(src, "packages/desktop/package.json")) || !existsSync(join(src, "node_modules")))
    throw new Error(`OPENCODE_SRC=${src} is not an installed OpenCode checkout. ${help}`)
  return src
}
