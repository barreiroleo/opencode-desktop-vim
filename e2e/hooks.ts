import { afterEach } from "vitest"
import { currentPage } from "./support/harness.ts"
import { screenshot } from "./support/page.ts"

// A screenshot of every failure, next to the app log in e2e/artifacts.
afterEach(async ({ task }) => {
  const page = currentPage()
  if (page && task.result?.state === "fail") await screenshot(page, `FAIL-${task.name.replace(/\W+/g, "-")}`).catch(() => {})
})
