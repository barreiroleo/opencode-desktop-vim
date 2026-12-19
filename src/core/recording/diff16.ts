export interface Edit16 {
  start: number
  stop: number
  text: string
}

const isHigh = (code: number) => code >= 0xd800 && code <= 0xdbff
const isLow = (code: number) => code >= 0xdc00 && code <= 0xdfff

/** The smallest single replacement in UTF-16 units turning `before` into `after`, never cutting a surrogate pair. */
export function diff16(before: string, after: string): Edit16 | undefined {
  if (before === after) return undefined
  const limit = Math.min(before.length, after.length)
  let prefix = 0
  while (prefix < limit && before.charCodeAt(prefix) === after.charCodeAt(prefix)) prefix++
  if (prefix > 0 && isHigh(before.charCodeAt(prefix - 1))) prefix--
  let suffix = 0
  while (suffix < limit - prefix && before.charCodeAt(before.length - 1 - suffix) === after.charCodeAt(after.length - 1 - suffix)) suffix++
  if (suffix > 0 && isLow(before.charCodeAt(before.length - suffix))) suffix--
  return { start: prefix, stop: before.length - suffix, text: after.slice(prefix, after.length - suffix) }
}
