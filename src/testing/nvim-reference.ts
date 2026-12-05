// Approach adapted from opencode-vim (MIT, Tarquinen), test/integration/reference.test.ts. See THIRD_PARTY_NOTICES.md.
import { spawnSync } from "node:child_process"

export interface NvimResult {
  text: string
  line: number
  col: number
}

export const hasNvim = spawnSync("nvim", ["--version"]).status === 0

/** Runs `keys` (Vim notation) on `text` in headless Neovim and reports the text and 0-based cursor. */
export function runNvim(text: string, keys: string): NvimResult {
  const lines = JSON.stringify(JSON.stringify(text.split("\n")))
  const lua = [
    "vim.o.startofline=true; vim.bo.tabstop=2; vim.bo.shiftwidth=2; vim.bo.expandtab=true",
    `vim.api.nvim_buf_set_lines(0,0,-1,false,vim.json.decode(${lines}))`,
    `vim.api.nvim_feedkeys(vim.api.nvim_replace_termcodes(${JSON.stringify(keys)},true,false,true),'xt',false)`,
    "local c=vim.api.nvim_win_get_cursor(0)",
    "io.write(vim.json.encode({text=table.concat(vim.api.nvim_buf_get_lines(0,0,-1,false),'\\n'),line=c[1]-1,col=c[2]}))",
  ].join("\n")
  const result = spawnSync("nvim", ["--headless", "-u", "NONE", "-i", "NONE", "-n", "-c", `lua ${lua}`, "-c", "qa!"], {
    encoding: "utf8",
  })
  if (result.status !== 0) throw new Error(`nvim failed: ${result.stderr}`)
  return JSON.parse(result.stdout) as NvimResult
}
