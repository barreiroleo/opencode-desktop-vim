/** Clipboard text as an engine wants it: LF line breaks, no NUL. */
export const cleanClipboardText = (text: string) => text.replace(/\r\n?/g, "\n").replaceAll("\0", "")
