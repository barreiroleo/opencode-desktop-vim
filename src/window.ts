import { Command, ComposerPill, Style, type Plugin } from "@opencode/plugin/gui"
import { createEffect, createSignal, on } from "solid-js"
import { createClipboard } from "./clipboard/window"
import { readConfig } from "./config"
import { VimController } from "./core/controller"
import { GuardedEngine } from "./core/guard"
import type { Mode } from "./core/ports"
import { VimeeEngine } from "./engines/vimee/engine"
import { DomOverlay } from "./ui/overlay-dom"
import { modeLabel, modeTone } from "./ui/mode-pill"
import css from "./ui/styles.css?inline"
import { declarations } from "./declarations"

export const setup: Plugin.Setup<typeof declarations> = (ctx) => {
  const config = readConfig(ctx.options)
  const [mode, setMode] = createSignal<Mode>(config.defaultMode)
  const overlay = new DomOverlay()
  const clipboard = createClipboard(ctx)
  const vimee = new VimeeEngine({ clipboard, overlay, defaultMode: config.defaultMode })
  const engine = new GuardedEngine({ inner: vimee, clipboard })
  const controller = new VimController({ engine, overlay, onMode: setMode })
  const enabled = () => ctx.stores.prefs.value.enabled

  controller.start()
  ctx.add(Style, css)
  createEffect(() => (enabled() ? controller.enable() : controller.disable()))
  createEffect(on(() => ctx.sessions.current(), () => controller.reset(), { defer: true }))

  ctx.add(Command, {
    id: "toggle",
    title: "Toggle Vim mode",
    description: "Turn modal editing in the prompt on or off",
    keywords: "vim modal editing",
    group: "Vim",
    slash: { name: "vim" },
    run: () => {
      const next = !enabled()
      ctx.stores.prefs.set({ enabled: next })
      ctx.toast.show({ title: next ? "Vim mode enabled" : "Vim mode disabled" })
    },
  })

  ctx.add(ComposerPill, {
    id: "mode",
    show: () => {
      if (!enabled() || config.modeIndicator === "none") return undefined
      return { label: modeLabel(mode()), tone: modeTone(mode()), title: "Vim mode" }
    },
  })

  return () => {
    controller.dispose()
    overlay.dispose()
  }
}
