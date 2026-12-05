import type { Vim } from "@replit/codemirror-vim-core"

/** Makes the next Up or Down start from what is typed now. The core keeps one history per kind of prompt. */
export function resetPromptHistory(Vim: Vim, prefix: string) {
  const state = Vim.getVimGlobalState_()
  const history = prefix === ":" ? state.exCommandHistoryController : state.searchHistoryController
  history.reset()
}

/** What Vim leaves in the message line after a search ran: the pattern with its prefix, unless the search said something itself. */
export function searchEcho(prefix: string, value: string, spoke: boolean): string | undefined {
  const searches = prefix === "/" || prefix === "?"
  return searches && value && !spoke ? prefix + value : undefined
}
