import { Plugin } from "@opencode/plugin/gui"
import { main } from "./clipboard/main"
import { declarations } from "./declarations"
import { setup } from "./window"

// The plugin id is the package name; the host assigns it.
export default Plugin.define({ ...declarations, setup, main })
