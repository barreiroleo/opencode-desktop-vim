import type { HostEditor } from "../../core/ports"
import type { Step, YankAction } from "./process-key"

export { cleanClipboardText } from "../../core/clipboard-text"

/** Real texts to copy for a step: unnamed-register yanks and deletes, decoded from snapshot units. */
export function clipboardWrites(step: Step, host: HostEditor): string[] {
  return step.actions
    .filter((action): action is YankAction => action.type === "yank" && !(action as YankAction).register && !!action.text)
    .map((action) => host.decode(action.text).replaceAll("\0", ""))
}
