export interface Replacement {
  from: number
  to: number
  text: string
}

/** The smallest single replacement turning `before` into `after`. Safe on encoded text, where one char is one unit. */
export function minimalEdit(before: string, after: string): Replacement | undefined {
  if (before === after) return undefined
  const limit = Math.min(before.length, after.length)
  let prefix = 0
  while (prefix < limit && before[prefix] === after[prefix]) prefix++
  let suffix = 0
  while (suffix < limit - prefix && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix++
  return { from: prefix, to: before.length - suffix, text: after.slice(prefix, after.length - suffix) }
}
