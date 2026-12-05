const NOPCRE_HINT = / \(set nopcre to use Vim regexps\)$/

/** The core words some messages its own way. Vim's wording is what a Vim user expects to read. */
export function vimMessage(text: string): string {
  const miss = /^No match found \/(.*)\/[a-z]*$/.exec(text.replace(NOPCRE_HINT, ""))
  if (miss) return `E486: Pattern not found: ${miss[1]}`
  const unknown = /^Not an editor command ":(.*)"$/.exec(text)
  if (unknown) return `E492: Not an editor command: ${unknown[1]}`
  return text.replace(NOPCRE_HINT, "")
}
