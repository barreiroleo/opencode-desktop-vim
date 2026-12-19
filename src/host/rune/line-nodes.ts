import type { LineView } from "../../ui/line-view"

interface UiNodes {
  text: (text: string, ...props: object[]) => any
  row: (...args: any[]) => any
  box: (...args: any[]) => any
}

const TEXT = Object.freeze({ mono: true, size: 13, color: "text-base" as SemanticToken })
const CARET = Object.freeze({ mono: true, size: 13, color: "bg-base" as SemanticToken })
const BLANK = "\u00a0"
const ROW = Object.freeze({ gap: 0, align: "center", px: 12, py: 4 })

/**
 * The element keys are what the e2e checks look for, so they are part of the contract:
 * `<name>` (the row), `<name>-before`, `<name>-caret`, `<name>-after`, `<name>-message` and `<name>-mode`.
 * The caret is an inverted block on the unit under it, a blank one at the end of the line.
 */
export function lineNode(ui: UiNodes, view: LineView, name: string) {
  if (view.kind === "line") {
    return ui.row(ROW, { key: name }, [
      ui.text(view.before, TEXT, { key: `${name}-before` }),
      ui.box({ fill: "text-strong" as SemanticToken, key: `${name}-caret-box` }, [ui.text(view.at || BLANK, CARET, { key: `${name}-caret` })]),
      ui.text(view.after, TEXT, { key: `${name}-after` }),
    ])
  }
  const color = view.kind === "mode" ? "text-weak" : "text-base"
  return ui.row(ROW, { key: name }, [ui.text(view.text, TEXT, { color, key: `${name}-${view.kind}` })])
}
