/** The CM5 token stream the core hands to its ex-command parsers. */
export class StringStream {
  pos = 0
  start = 0

  constructor(public string: string) {}

  eol() {
    return this.pos >= this.string.length
  }

  sol() {
    return this.pos === 0
  }

  peek() {
    return this.string.charAt(this.pos) || undefined
  }

  next() {
    if (this.pos < this.string.length) return this.string.charAt(this.pos++)
  }

  eat(match: string | RegExp | ((c: string) => boolean)) {
    const ch = this.string.charAt(this.pos)
    const ok = typeof match === "string" ? ch === match : typeof match === "function" ? ch && match(ch) : ch && match.test(ch)
    if (!ok) return undefined
    this.pos++
    return ch
  }

  eatWhile(match: string | RegExp | ((c: string) => boolean)) {
    const start = this.pos
    while (this.eat(match)) {}
    return this.pos > start
  }

  eatSpace() {
    const start = this.pos
    while (/\s/.test(this.string.charAt(this.pos))) this.pos++
    return this.pos > start
  }

  skipToEnd() {
    this.pos = this.string.length
  }

  skipTo(ch: string) {
    const found = this.string.indexOf(ch, this.pos)
    if (found < 0) return undefined
    this.pos = found
    return true
  }

  backUp(n: number) {
    this.pos -= n
  }

  column() {
    return this.start
  }

  indentation() {
    return /^\s*/.exec(this.string)![0].length
  }

  match(pattern: string | RegExp, consume?: boolean, caseInsensitive?: boolean) {
    if (typeof pattern === "string") return this.matchString(pattern, consume, caseInsensitive) ? true : null
    const match = this.string.slice(this.pos).match(pattern)
    if (match && match.index! > 0) return null
    if (match && consume !== false) this.pos += match[0].length
    return match
  }

  current() {
    return this.string.slice(this.start, this.pos)
  }

  private matchString(pattern: string, consume?: boolean, caseInsensitive?: boolean) {
    const cased = (s: string) => (caseInsensitive ? s.toLowerCase() : s)
    if (cased(this.string.substr(this.pos, pattern.length)) !== cased(pattern)) return false
    if (consume !== false) this.pos += pattern.length
    return true
  }
}
