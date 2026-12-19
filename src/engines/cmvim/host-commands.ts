import type { Vim } from "@replit/codemirror-vim-core"

/**
 * `:w`, `:wq` and `:x` send the prompt, since writing is what Enter does in the app. `ZZ` is handled by the guard.
 * `:wq` does not quit anything, because the prompt cannot be closed.
 */
export function installHostCommands(Vim: Vim, submit: () => void) {
  for (const [name, prefix] of [["write", "w"], ["wq", "wq"], ["xit", "x"]] as const) Vim.defineEx(name, prefix, submit)
}
