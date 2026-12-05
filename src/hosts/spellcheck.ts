/** The editor's own `spellcheck` attribute, kept while it is overridden. `null` means it had none. */
const originals = new WeakMap<HTMLElement, string | null>()

/** Turns spellcheck off, so words are not underlined while the editor is not for typing. */
export function muteSpellcheck(editor: HTMLElement) {
  if (!originals.has(editor)) originals.set(editor, editor.getAttribute("spellcheck"))
  editor.setAttribute("spellcheck", "false")
}

/** Gives the editor back the spellcheck setting it had before. */
export function restoreSpellcheck(editor: HTMLElement) {
  if (!originals.has(editor)) return
  const original = originals.get(editor)
  originals.delete(editor)
  if (original === null || original === undefined) editor.removeAttribute("spellcheck")
  else editor.setAttribute("spellcheck", original)
}
