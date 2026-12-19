import type { VimConfig } from "../../config"
import type { StatusView } from "../../core/status"
import { routeLines } from "../../ui/route-lines"
import type { LineView } from "../../ui/line-view"
import { lineNode } from "./line-nodes"

export const COMMAND_LINE_SLOT = "cmdline"
export const STATUS_BAR_SLOT = "statusbar"

interface LineSlots {
  changed: ScriptSignal<any[]>
  enabled: () => boolean
  view: () => StatusView
  config: VimConfig
  /** The `@opencode/ui` module; tests pass a fake. */
  ui?: any
}

/**
 * The command line and the messages in `composer.before` (nothing, and so no layout, while idle), or with `statusBar`
 * on, in a `window.bottom` bar that also shows the mode and the pending keys.
 */
export function registerLineSlots(ctx: WindowContext, { changed, enabled, view, config, ui = require("@opencode/ui") }: LineSlots): void {
  const lines = () => (enabled() ? routeLines(view(), config.statusBar) : { bar: undefined, statusBar: undefined })
  const slot = (id: string, at: "composer.before" | "window.bottom", pick: () => LineView | undefined) =>
    ctx.AddSlot({
      id,
      at,
      render: (v) => {
        const line = pick()
        // The content is the memo key, so a stale memo cannot outlive a change even if the signal's version lags.
        return line ? v.Memo(id, `${JSON.stringify(line)}:${changed.Version()}`, () => lineNode(ui, line, id)) : null
      },
    })
  if (config.statusBar) slot(STATUS_BAR_SLOT, "window.bottom", () => lines().statusBar)
  else slot(COMMAND_LINE_SLOT, "composer.before", () => lines().bar)
}
