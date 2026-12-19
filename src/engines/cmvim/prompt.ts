import type { Vim } from "@replit/codemirror-vim-core"

/** Makes the next Up or Down start from what is typed now. The core keeps one history per kind of prompt. */
export function resetPromptHistory(Vim: Vim, prefix: string) {
  const state = Vim.getVimGlobalState_()
  const history = prefix === ":" ? state.exCommandHistoryController : state.searchHistoryController
  history.reset()
}
