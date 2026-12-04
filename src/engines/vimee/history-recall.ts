/** Tracks the prompt history entry just recalled, so `j`/`k` keep browsing instead of moving the cursor. */
export class HistoryRecall {
  private text: string | undefined
  private awaiting = false

  /** `j`/`k` browse history when the prompt is empty or still shows the entry history put there. */
  canBrowse(current: string): boolean {
    if (current === "") return true
    // The app may fill the prompt after the dispatch returned, so the first text seen is the entry.
    if (this.awaiting) this.text = current
    this.awaiting = false
    return current === this.text
  }

  browsed(current: string) {
    this.text = current || undefined
    this.awaiting = true
  }

  clear() {
    this.text = undefined
    this.awaiting = false
  }
}
