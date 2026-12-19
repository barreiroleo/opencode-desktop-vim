import type { Prefs } from "./prefs"

const TITLE = "Toggle Vim mode"
const DESCRIPTION = "Turn modal editing in the prompt on or off"

interface Toggle {
  prefs: StoreValue<Prefs>
  enabled: () => boolean
}

/** The `/vim` slash command, its palette entry, and a switch in Settings. All three set the same stored preference. */
export function registerToggle(ctx: WindowContext, { prefs, enabled }: Toggle): void {
  const ui = require("@opencode/ui")
  const Toast = ctx.GetService("Toast")
  const set = (next: boolean) => prefs.Set({ enabled: next })

  ctx.AddCommand({
    id: "toggle",
    title: TITLE,
    description: DESCRIPTION,
    keywords: "vim modal editing",
    group: "Vim",
    slash: { name: "vim" },
    run: () => {
      const next = !enabled()
      set(next)
      Toast.Info(next ? "Vim mode enabled" : "Vim mode disabled")
    },
  })

  ctx.AddSetting({
    id: "vim-enabled",
    title: "Vim mode",
    description: DESCRIPTION,
    keywords: "vim modal editing",
    render: () =>
      ui.settingsRow(
        { id: "vim-enabled", title: "Vim mode", description: DESCRIPTION },
        ui.switch({ key: "vim-enabled-switch", label: "Vim mode", checked: enabled(), onChange: (event: UiEvent) => set(event.checked === true) }),
      ),
  })
}
