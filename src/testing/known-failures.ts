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
    // The core's dd on the last line registers "\ntwo" as linewise, so p adds a blank line. dk from the last line keeps a break.
    '"one\\ntwo" Gddp gives "one\\ntwo"',
    '"one\\ntwo\\nthree" Gdk',

    // The core leaves the caret where it was after yib, not at the start of the yanked text.
    '"call(a, b) end" f,yibP',
  ]),
}
