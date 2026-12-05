# Proposals for OpenCode

Changes in OpenCode that would make this plugin robust. They are based on OpenCode Desktop v2.4.3.

## Plugin API

- **Stable command ids.** Submit, prompt history and suggestion navigation are reached through `ctx.commands.run` with app command ids that may change between releases. The plugin falls back to synthesizing keys on the composer.
- **A key-handler hook for the composer.** A plugin cannot claim keys before the app handles them. The plugin has to intercept DOM key events instead.
- **A caret and selection API on `ctx.screen.composer`.** The plugin reads and writes the caret through the composer's DOM, which depends on internal selectors.
- **A slot next to the composer.** `ComposerPill` renders only inside a session, so the plugin cannot show the mode in other views.

## Documentation inconsistencies

- `migrate-v1.mdx` shows the old `plugin` config key instead of `plugins`.
- The GUI plugin docs do not mention that `Esc` in the composer interrupts the session (`prompt.stop`). A plugin that handles `Esc` must know this.
- App command ids for `ctx.commands.run` are unstable, but this is stated only in a code comment in `packages/plugin/src/gui/host-apis.ts`.
