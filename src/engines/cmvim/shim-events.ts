/** CM5 event emitter and operations. */
export class ShimEvents {
  state: Record<string, any> = {}
  curOp: any = null
  _handlers: Record<string, Function[]> = {}

  on(type: string, f: Function) {
    ;(this._handlers[type] ??= []).push(f)
  }

  off(type: string, f: Function) {
    this._handlers[type] = (this._handlers[type] ?? []).filter((h) => h !== f)
  }

  signal(type: string, ...args: any[]) {
    for (const handler of [...(this._handlers[type] ?? [])]) handler(...args)
  }

  /**
   * Runs `fn` as one CM operation. The core marks its own edits with `curOp.isVimOp` and reads it inside the
   * `cursorActivity` handler. So the event fires once at the end, while `curOp` is still set. Clearing it first
   * makes the core treat its own cursor moves as external ones and reset its column memory.
   */
  operation<T>(fn: () => T, _force?: boolean): T {
    if (this.curOp) return fn()
    this.curOp = { $d: 0 }
    try {
      return fn()
    } finally {
      if (this.curOp.cursorActivity) this.signal("cursorActivity", this)
      this.curOp = null
    }
  }

  onBeforeEndOperation() {}

  protected activity() {
    if (this.curOp) this.curOp.cursorActivity = true
    else this.signal("cursorActivity", this)
  }
}
