/**
 * Audit cases (by title) the engine does not match Neovim on. They run as `it.fails`.
 * U (line undo) is dropped with a message. The reference itself is not a useful oracle: headless Neovim undoes back to
 * the empty buffer it started from. The host's native undo keeps no per-line history to restore.
 */
export const AUDIT_KNOWN_FAILURES = ["U: xxU", "V A: VjjAX<Esc>"] as const
