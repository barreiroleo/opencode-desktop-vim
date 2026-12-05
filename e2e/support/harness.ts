import { beforeAll, beforeEach, inject } from "vitest"
import type { Page } from "playwright-core"
import { startApp, stopApp, type App, type PluginOptions } from "./app.ts"
import { freshComposer } from "./page.ts"

declare module "vitest" {
  export interface ProvidedContext {
    e2e: { root: string; pluginDir: string }
  }
}

// The suite runs every file in one process without isolation, so the running app survives from one file to the next.
const state = globalThis as unknown as { __e2eApp?: { key: string; app: App } }

/**
 * The page of an app running the plugin with `options`. The app is reused while the options stay the same and
 * restarted when they change, since the server reads them at startup.
 */
export async function useApp(options: PluginOptions = {}): Promise<Page> {
  const key = JSON.stringify(options)
  const ctx = inject("e2e")
  if (state.__e2eApp && state.__e2eApp.key !== key) {
    await stopApp(ctx, state.__e2eApp.app)
    state.__e2eApp = undefined
  }
  state.__e2eApp ??= { key, app: await startApp(ctx, `app-${Date.now()}`, options) }
  return state.__e2eApp.app.page
}

/**
 * For a test file: starts or reuses the app with `options` once, and gives each test an empty composer in insert mode.
 * Returns the page getter, since the page only exists after `beforeAll`.
 */
export function composer(options: PluginOptions = {}): () => Page {
  let page: Page
  beforeAll(async () => {
    page = await useApp(options)
  })
  beforeEach(() => freshComposer(page))
  return () => page
}

/** The page of the running app, for the failure hook. */
export const currentPage = (): Page | undefined => state.__e2eApp?.app.page
