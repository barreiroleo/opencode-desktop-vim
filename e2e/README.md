# Testing in a real app

Stable Desktop never opens a remote debugging port (`packages/desktop/src/main/lifecycle/configure.ts`).
`npm run e2e` drives a dev build from source, with Playwright over CDP.

```bash
git clone --branch v2.4.3 --depth 1 https://github.com/anomalyco/opencode.git ~/opencode-2.4.3
(cd ~/opencode-2.4.3 && bun install)
OPENCODE_SRC=~/opencode-2.4.3 npm run e2e
```

The run takes about 2.5 minutes and needs ports 5173 and 9333 free (`OPENCODE_E2E_CDP_PORT` changes the second).
It fails at once, with the steps above, when `OPENCODE_SRC` is missing.

- **The plugin is built in a copy.** The setup copies the tracked files to a temp directory, runs `npm ci` and `npm run build` there, and loads that copy. `dist/` is never rewritten, so a Desktop that loads it keeps working.
- **The app is isolated.** `bun dev` starts in its own process group with `OPENCODE_DESKTOP_TEST_ROOT` (user data, database, config, cache and state under a temp directory) and `OPENCODE_CONFIG_DIR` holding the plugin entry in the object form. The user's sessions and settings are not touched.
- **Cleanup is by process group and by marker.** The group does not reach the server child (`serve --service`), which starts in its own session, so every process also carries an `OPENCODE_E2E_ROOT` variable. Teardown stops the group and the marked processes, never anything by name or port, and removes the temp directory. This needs `/proc`, so it runs on Linux.
- **Files share an app.** `tests/*.test.ts` run in one process, one at a time. The app restarts only when the plugin options change, so `*.options.test.ts` files run last.
- **Some tests call a model.** `modes-esc`, `history-popover` and `toggle-session` send prompts to the dev build's default model (Big Pickle, which needs no key), and the Esc tests interrupt long answers.
- **The clipboard is the machine's.** The unnamed register mirrors the system clipboard, so the clipboard tests overwrite it.

Screenshots of failures, a few named ones, and the app logs go to `artifacts/` (ignored by git).

`support/` has the launcher (`app.ts`), process control (`processes.ts`), the plugin build and the page helpers (`page.ts`).
A test file starts with `const page = composer(options)`, which gives each test an empty composer in insert mode.

GUI plugins do not load in the web UI. Bundles reach the windows only through Electron IPC.

The host facts the tests rely on are in [docs/desktop-host.md](../docs/desktop-host.md).
