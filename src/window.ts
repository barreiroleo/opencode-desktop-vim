import { Command, ComposerPill, Style, type Plugin } from "@opencode/plugin/gui"
import { createEffect, createSignal, on } from "solid-js"
import { createClipboard } from "./clipboard/window"
import { readConfig } from "./config"
import { VimController } from "./core/controller"
import { GuardedEngine } from "./core/guard"
import { createEngine } from "./engines/create"
import { DomOverlay } from "./ui/overlay-dom"
import { StatusLine, type StatusView } from "./core/status"
import { pillLabel, pillTone } from "./ui/mode-pill"
import css from "./ui/styles.css?inline"
import { declarations } from "./declarations"

export const setup: Plugin.Setup<typeof declarations> = (ctx) => {
  const config = readConfig(ctx.options)
  const [view, setView] = createSignal<StatusView>({ mode: config.defaultMode, keys: "", message: "", oneShot: false })
  const status = new StatusLine(config.defaultMode, setView)
  const overlay = new DomOverlay()
  const clipboard = createClipboard(ctx)
  const inner = createEngine(config.engine, { clipboard, overlay, defaultMode: config.defaultMode, onMessage: (text) => status.message(text) })
  const engine = new GuardedEngine({ inner, clipboard, feedback: status })
  const controller = new VimController({ engine, overlay, onMode: (mode) => status.setMode(mode) })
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
      return { label: pillLabel(view()), tone: pillTone(view()), title: "Vim mode" }
    },
  })

  return () => {
    controller.dispose()
    status.dispose()
    overlay.dispose()
  }
}
