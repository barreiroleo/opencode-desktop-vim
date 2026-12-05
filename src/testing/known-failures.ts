import { AUDIT_KNOWN_FAILURES } from "../engines/contract/audit-known-failures"
import type { EngineId } from "./rig"

/**
 * Contract and parity tests (by name) an engine does not pass yet. They run as `it.fails`, so the suite stays green,
 * and a fix makes them fail until the name is removed here.
 */
export const KNOWN_FAILURES: Record<EngineId, ReadonlySet<string>> = {
  vimee: new Set(AUDIT_KNOWN_FAILURES.vimee),
  cmvim: new Set([
    ...AUDIT_KNOWN_FAILURES.cmvim,
    // The engine does not flash yanked text yet.
    "flashes the yanked text until the timer fires",
    "yanks to the clipboard, flashes the block and returns to normal",

    // Visual block differs from Neovim in the core: short lines are not clipped, padded by A or skipped by I.
    "clips the highlight to short lines",
    "skips short lines for I and pads them for A",
    '"abcd\\nef\\nijkl" lll<C-v>jjAX<Esc>',
    '"abcd\\nef\\nijkl" lll<C-v>jjIX<Esc>',
    // The core leaves the caret on the last line of the block after A, and repeats an insert with a line break.
    "leaves the cursor on the first line where the insert began",
    '"abcd\\nefgh\\nijkl" l<C-v>jAX<Esc>',
    "does not repeat an insert that holds a line break",

    // The core's dd on the last line registers "\ntwo" as linewise, so p adds a blank line. dk from the last line keeps a break.
    '"one\\ntwo" Gddp gives "one\\ntwo"',
    '"one\\ntwo\\nthree" Gdk',

    // The core leaves the caret where it was after yib, not at the start of the yanked text.
    '"call(a, b) end" f,yibP',
  ]),
}
