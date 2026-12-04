import { clipboard } from "electron"
import type { Plugin } from "@opencode/plugin/gui"
import { ClipboardIpc } from "./contract"

export const main: Plugin.MainSetup = (ctx) => {
  ctx.provide(ClipboardIpc, { read: () => clipboard.readText() })
}
