import type { StatusView } from "../../core/status"
import { barView } from "../command-line/bar-view"
import type { LineView } from "../line-view"
import { modeText } from "../mode-line/mode-view"

/** As in Vim with cmdheight=0, the command line being typed replaces the mode, and so does a message until it fades. A notice follows the mode. */
export const statusBarView = (view: StatusView): LineView => barView({ ...view, notice: "" }) ?? { kind: "mode", text: [modeText(view), view.notice].filter(Boolean).join(" ") }
