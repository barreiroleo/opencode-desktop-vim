import { Schema } from "effect"
import { Ipc } from "@opencode/plugin/gui"

/** Windows cannot read the clipboard, so the main process reads it for them. */
export const ClipboardIpc = Ipc.define({
  id: "opencode-desktop-vim.clipboard",
  methods: { read: { output: Schema.String } },
})
