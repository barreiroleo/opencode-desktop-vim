import { Schema } from "effect"
import { Plugin, Store } from "@opencode/plugin/gui"

const Prefs = Schema.Struct({ enabled: Schema.Boolean })

export const declarations = Plugin.define({
  stores: { prefs: Store.global(Prefs, { enabled: true }) },
})
