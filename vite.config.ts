import { defineConfig } from "vitest/config"
import { gui } from "@opencode/plugin/gui/vite"

export default defineConfig({
  plugins: [gui()],
  test: { environment: "happy-dom", include: ["src/**/*.test.ts", "build/**/*.test.ts", "scripts/**/*.test.ts"] },
})
