/** What a line of the command-line bar or the status bar shows. A command line is split around the caret so the view can draw the block on one unit. */
export type LineView =
  | { kind: "line"; before: string; at: string; after: string }
  | { kind: "message"; text: string }
  | { kind: "mode"; text: string }
