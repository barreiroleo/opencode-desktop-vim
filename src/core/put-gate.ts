/** Keys that arrive while a clipboard read is in flight wait here and replay in order afterwards. */
export class PutGate<T> {
  private queue: T[] = []
  private epoch = 0
  reading = false

  /** Starts a read and returns the epoch it belongs to. */
  begin(): number {
    this.reading = true
    return this.epoch
  }

  /** Whether a read that began at `epoch` is still wanted. */
  finish(epoch: number): boolean {
    if (epoch !== this.epoch) return false
    this.reading = false
    return true
  }

  enqueue(item: T) {
    this.queue.push(item)
  }

  next(): T | undefined {
    return this.reading ? undefined : this.queue.shift()
  }

  /** Drops the queue and invalidates any read in flight. */
  cancel() {
    this.epoch++
    this.reading = false
    this.queue = []
  }

  dropQueued() {
    this.queue = []
  }
}
