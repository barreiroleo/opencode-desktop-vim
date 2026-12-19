import { readConfig } from "../../config"
import { createEngine } from "../../engines/create"
import { GuardedEngine } from "../../core/guard"
import { KeyController } from "../../core/key-controller"
import { StatusLine } from "../../core/status"
import type { Overlay } from "../../core/ports"
import { YANK_NOTE_MS } from "../../core/yank-flash"
import { createClipboard } from "./clipboard"
import { applyDeferred } from "./deferred"
import { createKeyHandler } from "./key-handler"
import { readPrefs } from "./prefs"
import { registerToggle } from "./toggle"
import { registerModeSlot } from "./mode-slot"
import { registerLineSlots } from "./line-slot"

const plugin = require("@opencode/plugin")

const DEFAULT_MODE = "insert"
const NO_OVERLAY: Overlay = { caret() {}, highlight() {}, clear() {} }

// `export =` makes module.exports the plugin itself, which is what the host loads. `plugin.defineWindow` returns the half.
export = plugin.defineWindow((ctx: WindowContext) => {
  const Composer = ctx.GetService("Composer")
  const System = ctx.GetService("System")
  const Store = ctx.GetService("Store")
  const config = readConfig(ctx.options, (message) => console.warn(message))
  const prefs = Store.Value("prefs", { enabled: true })
  const changed = ctx.CreateSignal()
  const enabled = () => readPrefs(prefs.Get()).enabled

  const status = new StatusLine(DEFAULT_MODE, () => changed.Fire())
  const clipboard = createClipboard(System)
  const onYank = config.yankFlash ? (note: string) => status.message(note, YANK_NOTE_MS) : undefined
  const inner = createEngine({ clipboard, overlay: NO_OVERLAY, defaultMode: DEFAULT_MODE, onMessage: (text) => status.message(text), onYank })
  const engine = new GuardedEngine({ inner, clipboard, feedback: status })
  const controller = new KeyController({
    engine,
    onMode: (mode) => status.setMode(mode),
    onDeferred: (result) => applyDeferred(Composer, result),
  })

  ctx.AddComposerKeyHandler({
    id: "vim",
    onKey: createKeyHandler({
      composer: Composer,
      enabled,
      onKey: (key, view) => controller.onKey(key, view),
      log: (message) => console.error(message),
    }),
  })

  const sync = () => (enabled() ? controller.enable() : controller.disable())
  sync()
  prefs.Changed.Connect(() => (sync(), changed.Fire()))
  const reset = () => controller.reset()
  ctx.GetService("Sessions").RoutedChanged.Connect(reset)
  ctx.GetService("App").RouteChanged.Connect(reset)
  // Losing the composer cancels a pending command and a visual selection, as blur did in the DOM host.
  Composer.FocusChanged.Connect((focused) => focused || controller.blur())

  registerToggle(ctx, { prefs, enabled })
  registerModeSlot(ctx, { changed, enabled, view: () => status.current, config })
  registerLineSlots(ctx, { changed, enabled, view: () => status.current, config })
})
