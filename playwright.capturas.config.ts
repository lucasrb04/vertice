import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config";

/** Capturas da 4.6 (`pnpm capturas`, D67): fora da suíte E2E, com o seed de demonstração no banco de teste. */
export default defineConfig({
  ...base,
  testMatch: "capturas.ts",
  globalSetup: "./e2e/capturas-setup.ts",
  // Escala 2: imagens nítidas na impressão do TCC.
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], deviceScaleFactor: 2 } }],
});
