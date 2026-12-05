import { AUDIT_KNOWN_FAILURES } from "../engines/contract/audit-known-failures"

/**
 * Contract and parity tests (by name) the engine does not pass yet. They run as `it.fails`, so the suite stays green,
 * and a fix makes them fail until the name is removed here.
 */
export const KNOWN_FAILURES: ReadonlySet<string> = new Set(AUDIT_KNOWN_FAILURES)
