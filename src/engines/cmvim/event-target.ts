/** A minimal DOM event target for the core's key listeners. The runtime has no EventTarget. */
export class MiniEventTarget {
  private handlers: Record<string, Function[]> = {}

  addEventListener(type: string, handler: Function) {
    const list = this.handlers[type] ?? (this.handlers[type] = [])
    if (!list.includes(handler)) list.push(handler)
  }

  removeEventListener(type: string, handler: Function) {
    this.handlers[type] = (this.handlers[type] ?? []).filter((h) => h !== handler)
  }

  /** Accepts any object with a `type`. Returns whether nothing prevented it. */
  dispatchEvent(event: { type: string; defaultPrevented?: boolean }): boolean {
    for (const handler of [...(this.handlers[event.type] ?? [])]) handler(event)
    return !event.defaultPrevented
  }
}
