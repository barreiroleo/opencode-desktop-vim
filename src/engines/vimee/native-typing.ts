import type { HostEditor } from "../../core/ports"
import type { VimKey } from "./keys"

/** Applies a typed key by hand, for a queued key that turned out to be plain insert-mode typing. */
export function typeKey(key: VimKey, host: HostEditor) {
  const { cursor } = host.snapshot()
  if (key.name === "Backspace") {
    if (cursor > 0) {
      host.replace(cursor - 1, cursor, "")
      host.setCursor(cursor - 1)
    }
    return
  }
  const typed = key.name === "Enter" ? "\n" : [...key.name].length === 1 ? host.encode(key.name) : ""
  if (!typed) return
  host.replace(cursor, cursor, typed)
  host.setCursor(cursor + typed.length)
}
