import type { StatusView } from "../core/status"
import { barView, type BarView } from "./command-line/bar-view"
import type { LineView } from "./line-parts"
import { statusBarView } from "./status-bar/status-bar-view"

/** With the status bar on, it takes the command line and the messages, and the bar above the composer stays away. */
export function routeLines(view: StatusView, statusBar: boolean): { bar: BarView | undefined; statusBar: LineView | undefined } {
  return statusBar ? { bar: undefined, statusBar: statusBarView(view) } : { bar: barView(view), statusBar: undefined }
}
