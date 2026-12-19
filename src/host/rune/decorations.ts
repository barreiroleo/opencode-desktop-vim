import type { ComposerDecorations } from "../../core/key-result"

/** The decoration call of the host's Composer service, which contract 1.24 added. */
export interface DecoratingComposer {
  SetDecorations?: (decor: ComposerDecorations) => void
}

/**
 * Sends decorations to the host outside a key. Answers undefined on a host older than 1.24, which has no
 * `SetDecorations`, so callers fall back to what they did before. A failing call is logged once and never thrown,
 * because it can run from a timer or a focus change.
 */
export function createDecorationSink(composer: object, log: (message: string) => void): ((decor: ComposerDecorations) => void) | undefined {
  const { SetDecorations } = composer as DecoratingComposer
  if (typeof SetDecorations !== "function") return undefined
  let reported = false
  return (decor) => {
    try {
      SetDecorations.call(composer, decor)
    } catch (error) {
      if (!reported) log(`opencode-desktop-vim: setting decorations failed: ${String(error)}`)
      reported = true
    }
  }
}
