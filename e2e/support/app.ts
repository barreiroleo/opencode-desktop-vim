import { spawn } from "node:child_process"
import { closeSync, mkdirSync, openSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { chromium, type Browser, type Page } from "playwright-core"
import { ARTIFACTS, CDP_PORT, RENDERER_PORT, openCodeSource } from "./env.ts"
import { MARKER, portInUse, stopRun, waitForPortFree } from "./processes.ts"

/** The `options` of the plugin entry, as in `opencode.json`. */
export type PluginOptions = Record<string, unknown>

export interface RunContext {
  /** A temp directory owned by this run. Everything the app writes goes below it. */
  root: string
  /** The built copy of the plugin. */
  pluginDir: string
}

export interface App {
  browser: Browser
  page: Page
  launcherPid: number
}

const EDITOR = '[data-component="composer-editor"]'
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Throws unless both ports are free, so the run never talks to somebody else's app. */
export async function assertPortsFree() {
  for (const port of [CDP_PORT, RENDERER_PORT])
    if (await portInUse(port)) throw new Error(`Port ${port} is in use. Stop whatever listens on it (the dev build needs ${RENDERER_PORT} and ${CDP_PORT}), and run again.`)
}

/**
 * Starts the OpenCode Desktop dev build in its own process group, with a config dir and a data root of its own.
 * `OPENCODE_DESKTOP_TEST_ROOT` moves the app's user data, database, config, cache and state under `dir`, so neither the
 * user's sessions nor their settings are touched. The plugin entry uses the object form so tests can set options.
 */
export async function startApp(ctx: RunContext, name: string, options: PluginOptions): Promise<App> {
  const dir = join(ctx.root, name)
  const configDir = join(dir, "config")
  mkdirSync(configDir, { recursive: true })
  const entry = { package: ctx.pluginDir, options }
  writeFileSync(join(configDir, "opencode.jsonc"), JSON.stringify({ plugins: [entry] }, null, 2))

  mkdirSync(ARTIFACTS, { recursive: true })
  const log = openSync(join(ARTIFACTS, `${name}.log`), "w")
  const child = spawn("bun", ["dev"], {
    cwd: join(openCodeSource(), "packages/desktop"),
    detached: true,
    stdio: ["ignore", log, log],
    env: {
      ...process.env,
      [MARKER]: ctx.root,
      OPENCODE_CONFIG_DIR: configDir,
      OPENCODE_DESKTOP_TEST_ROOT: join(dir, "test-root"),
      OPENCODE_DESKTOP_REMOTE_DEBUGGING_PORT: String(CDP_PORT),
    },
  })
  closeSync(log)
  child.unref()
  const launcherPid = child.pid!
  // The setup that owns the run kills the group from this file if the tests die without stopping the app.
  writeFileSync(join(ctx.root, "launcher.pid"), String(launcherPid))
  try {
    const browser = await connectWhenReady()
    return { browser, launcherPid, page: await mainWindow(browser) }
  } catch (error) {
    await stopRun(ctx.root, launcherPid)
    await waitForPortFree(CDP_PORT)
    await waitForPortFree(RENDERER_PORT)
    throw new Error(`The app did not come up (log: e2e/artifacts/${name}.log): ${error}`)
  }
}

export async function stopApp(ctx: RunContext, app: App) {
  await app.browser.close().catch(() => {})
  await stopRun(ctx.root, app.launcherPid)
  await waitForPortFree(CDP_PORT)
  await waitForPortFree(RENDERER_PORT)
}

async function connectWhenReady(timeoutMs = 180_000): Promise<Browser> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    try {
      return await chromium.connectOverCDP(`http://127.0.0.1:${CDP_PORT}`)
    } catch (error) {
      if (Date.now() > deadline) throw error
      await sleep(1_000)
    }
  }
}

/**
 * The renderer window of the app, once the plugin is bound to the composer. The plugin draws nothing at first (and with
 * every indicator off, never), so the signal is Esc turning the composer to normal mode.
 */
async function mainWindow(browser: Browser, timeoutMs = 120_000): Promise<Page> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const page = browser.contexts().flatMap((context) => context.pages()).find((candidate) => candidate.url().startsWith(`http://localhost:${RENDERER_PORT}`))
    // The window still navigates while the app starts, which makes its first queries throw.
    if (page && (await pluginBound(page).catch(() => false))) return page
    if (Date.now() > deadline) throw new Error("no window with a Vim-bound composer")
    await sleep(1_000)
  }
}

async function pluginBound(page: Page): Promise<boolean> {
  const editor = await page.$(EDITOR)
  if (!editor) return false
  await editor.click()
  await page.keyboard.press("Escape")
  await sleep(200)
  const normal = (await editor.getAttribute("data-vim-mode")) === "normal"
  if (normal) await page.keyboard.press("i")
  return normal
}
