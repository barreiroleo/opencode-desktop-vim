import { Command, Style, type Plugin } from "@opencode/plugin/gui"
import { createEffect, createSignal, on } from "solid-js"
import { createClipboard } from "./clipboard/window"
import { readConfig } from "./config"
import { VimController } from "./core/controller"
import { GuardedEngine } from "./core/guard"
import { createEngine } from "./engines/create"
import { DomOverlay } from "./ui/overlay-dom"
import { StatusLine, type StatusView } from "./core/status"
import css from "./ui/styles.css?inline"
import barCss from "./ui/command-line/styles.css?inline"
import { CommandLineBar } from "./ui/command-line/bar-dom"
import { barView } from "./ui/command-line/bar-view"
import modeCss from "./ui/mode-line/styles.css?inline"
import { ModeIndicator } from "./ui/mode-line/mode-dom"
import { modeView } from "./ui/mode-line/mode-view"
import { declarations } from "./declarations"

export const setup: Plugin.Setup<typeof declarations> = (ctx) => {
  const config = readConfig(ctx.options)
  const [view, setView] = createSignal<StatusView>({ mode: config.defaultMode, keys: "", message: "", oneShot: false, commandLine: undefined })
  const status = new StatusLine(config.defaultMode, setView)
  const overlay = new DomOverlay()
  const bar = new CommandLineBar(window, () => ctx.appearance.font("mono"))
  const modeLine = new ModeIndicator(window, () => ctx.appearance.font("mono"))
  const clipboard = createClipboard(ctx)
  const inner = createEngine({ clipboard, overlay, defaultMode: config.defaultMode, onMessage: (text) => status.message(text) })
  const engine = new GuardedEngine({ inner, clipboard, feedback: status })
  // The bar anchors to the same editor as the block caret.
  const binding = { attach: (editor: HTMLElement | undefined) => (overlay.attach(editor), bar.attach(editor), modeLine.attach(editor)) }
  const controller = new VimController({ engine, overlay: binding, onMode: (mode) => status.setMode(mode) })
  const enabled = () => ctx.stores.prefs.value.enabled

  controller.start()
  ctx.add(Style, css + barCss + modeCss)
  createEffect(() => bar.render(enabled() ? barView(view()) : undefined))
  createEffect(() => modeLine.render(enabled() && config.modeIndicator !== "none" ? modeView(view()) : undefined))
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

  return () => {
    controller.dispose()
    status.dispose()
    overlay.dispose()
    bar.dispose()
    modeLine.dispose()
  }
}
