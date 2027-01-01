import { Command, Slot, Style, type Plugin } from "@opencode/plugin/gui"
import { createEffect, createSignal, on } from "solid-js"
import { createClipboard } from "./clipboard/window"
import { readConfig } from "./config"
import { VimController } from "./hosts/controller-dom"
import { GuardedEngine } from "./core/guard"
import { createEngine } from "./engines/create"
import { DomOverlay } from "./ui/overlay-dom"
import { StatusLine, type StatusView } from "./core/status"
import css from "./ui/styles.css?inline"
import barCss from "./ui/command-line/styles.css?inline"
import { CommandLineBar } from "./ui/command-line/bar-dom"
import { routeLines } from "./ui/route-lines"
import modeCss from "./ui/mode-line/styles.css?inline"
import { ModeIndicator } from "./ui/mode-line/mode-dom"
import { modeView } from "./ui/mode-line/mode-view"
import statusBarCss from "./ui/status-bar/styles.css?inline"
import { StatusBar } from "./ui/status-bar/status-bar-dom"
import { declarations } from "./declarations"

const DEFAULT_MODE = "insert"

export const setup: Plugin.Setup<typeof declarations> = (ctx) => {
  const config = readConfig(ctx.options)
  const [view, setView] = createSignal<StatusView>({ mode: DEFAULT_MODE, keys: "", message: "", notice: "", oneShot: false, commandLine: undefined })
  const status = new StatusLine(DEFAULT_MODE, setView)
  const overlay = new DomOverlay()
  const bar = new CommandLineBar(window, () => ctx.appearance.font("mono"))
  const { modeIndicator, modeBorder } = config.composer
  const modeLine = new ModeIndicator(window, () => ctx.appearance.font("mono"), { text: modeIndicator, border: modeBorder })
  const statusBar = new StatusBar(window, () => ctx.appearance.font("mono"))
  const clipboard = createClipboard(ctx)
  const inner = createEngine({ clipboard, overlay, defaultMode: DEFAULT_MODE, onMessage: (text) => status.message(text) })
  const engine = new GuardedEngine({ inner, clipboard, feedback: status })
  // The bar anchors to the same editor as the block caret.
  const binding = { attach: (editor: HTMLElement | undefined) => (overlay.attach(editor), bar.attach(editor), modeLine.attach(editor), statusBar.attach(editor)) }
  const controller = new VimController({ engine, overlay: binding, onMode: (mode) => status.setMode(mode) })
  const enabled = () => ctx.stores.prefs.value.enabled

  controller.start()
  ctx.add(Style, css + barCss + modeCss + statusBarCss)
  const lines = () => (enabled() ? routeLines(view(), config.statusBar) : { bar: undefined, statusBar: undefined })
  createEffect(() => bar.render(lines().bar))
  createEffect(() => modeLine.render(enabled() && (modeIndicator || modeBorder) ? modeView(view()) : undefined))
  if (config.statusBar) {
    ctx.add(Slot, { at: "window.bottom", render: () => statusBar.element() })
    createEffect(() => statusBar.render(lines().statusBar))
  }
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
    statusBar.dispose()
  }
}
