import type { VimConfig } from "../../config"
import type { StatusView } from "../../core/status"
import { modeView, type Tone } from "../../ui/mode-line/mode-view"

const COLORS: Record<Tone, SemanticToken> = {
  insert: "status-success",
  normal: "status-warning",
  visual: "accent",
  command: "status-info",
}

interface ModeSlot {
  changed: ScriptSignal<any[]>
  enabled: () => boolean
  view: () => StatusView
  config: VimConfig
}

/**
 * The mode name (and the keys waiting for more) at the right end of the composer toolbar, coloured by mode.
 * TODO: `composer.modeBorder`, `statusBar` and the command line need slots and decorations the fork does not have yet.
 */
export function registerModeSlot(ctx: WindowContext, { changed, enabled, view, config }: ModeSlot): void {
  if (!config.composer.modeIndicator) return
  const ui = require("@opencode/ui")
  ctx.AddSlot({
    id: "mode",
    at: "composer.toolbar",
    render: (v) => {
      if (!enabled()) return null
      const current = modeView(view())
      return v.Memo("mode", `${changed.Version()}`, () => ui.text(current.text, { size: 11, weight: "semibold", color: COLORS[current.tone] }))
    },
  })
}
