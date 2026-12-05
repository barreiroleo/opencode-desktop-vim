import { readdirSync, readFileSync } from "node:fs"
import { connect } from "node:net"
import { join } from "node:path"

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The environment variable that tags every process of one run, detached ones included. */
export const MARKER = "OPENCODE_E2E_ROOT"

/** Whether something listens on the loopback port, on IPv4 or IPv6. */
export async function portInUse(port: number): Promise<boolean> {
  const probe = (host: string) =>
    new Promise<boolean>((resolve) => {
      const socket = connect({ port, host })
      socket.once("connect", () => (socket.destroy(), resolve(true)))
      socket.once("error", () => resolve(false))
    })
  return (await probe("127.0.0.1")) || (await probe("::1"))
}

/**
 * The processes started by the run `root` that carry its marker. The app starts its `serve --service` child in a new
 * session, so the process group of the launcher does not reach it, but it inherits the marker. Names and ports are never matched, so the user's
 * own Desktop is left alone. Needs /proc, which means Linux.
 */
export function markedPids(root: string): number[] {
  const tag = `${MARKER}=${root}`
  const pids: number[] = []
  for (const entry of readdirSync("/proc")) {
    if (!/^\d+$/.test(entry)) continue
    try {
      if (readFileSync(`/proc/${entry}/environ`, "utf8").split("\0").includes(tag)) pids.push(Number(entry))
    } catch {
      // Gone already, or owned by someone else.
    }
  }
  return pids.filter((pid) => pid !== process.pid)
}

function groupAlive(pgid: number): boolean {
  try {
    process.kill(-pgid, 0)
    return true
  } catch {
    return false
  }
}

function signal(pid: number, name: NodeJS.Signals, group = false) {
  try {
    process.kill(group ? -pid : pid, name)
  } catch {
    // Already dead.
  }
}

/** The launcher pid that `startApp` recorded, which is the id of the process group of the whole app. */
export function recordedLauncher(root: string): number | undefined {
  try {
    return Number(readFileSync(join(root, "launcher.pid"), "utf8")) || undefined
  } catch {
    return undefined
  }
}

/**
 * Stops the launcher's process group and every process carrying the marker. SIGTERM first, SIGKILL after 8 s. The group
 * is the main way, since Electron's own processes do not show the marker, and the marker reaches the server child, which
 * leaves the group.
 */
export async function stopRun(root: string, launcherPid = recordedLauncher(root)) {
  if (launcherPid) signal(launcherPid, "SIGTERM", true)
  for (const pid of markedPids(root)) signal(pid, "SIGTERM")
  const running = () => markedPids(root).length > 0 || (launcherPid !== undefined && groupAlive(launcherPid))
  for (let waited = 0; waited < 16_000; waited += 250) {
    if (!running()) return
    if (waited === 8_000) {
      if (launcherPid) signal(launcherPid, "SIGKILL", true)
      for (const pid of markedPids(root)) signal(pid, "SIGKILL")
    }
    await sleep(250)
  }
  throw new Error(`Processes of the e2e run ${root} survived SIGKILL`)
}

export async function waitForPortFree(port: number, timeoutMs = 15_000) {
  for (let waited = 0; waited < timeoutMs; waited += 250) {
    if (!(await portInUse(port))) return
    await sleep(250)
  }
  throw new Error(`Port ${port} is still in use. Stop whatever listens on it, and run again.`)
}
