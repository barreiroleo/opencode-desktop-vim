import { execFileSync } from "node:child_process"
import { copyFileSync, existsSync, mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { REPO } from "./env.ts"

/**
 * Builds the plugin in a copy of the repo, so that running the suite never rewrites `dist/`, which the user's own
 * Desktop may be loading. The copy has the tracked files with their working-tree contents.
 */
export function buildPluginCopy(dest: string) {
  const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: REPO }).toString().split("\0").filter(Boolean)
  for (const file of tracked) {
    if (!existsSync(join(REPO, file))) continue
    mkdirSync(dirname(join(dest, file)), { recursive: true })
    copyFileSync(join(REPO, file), join(dest, file))
  }
  // Install scripts would download the Electron binary, which the build does not need.
  execFileSync("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund", "--prefer-offline"], { cwd: dest, stdio: "inherit" })
  execFileSync("npm", ["run", "build"], { cwd: dest, stdio: "inherit" })
}
