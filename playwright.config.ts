import { defineConfig, devices } from "@playwright/test";

import { DEMO_PORT, DEMO_URL } from "./tests/support/demo";

// Los mismos valores que factory.json → commands.dev y appUrl.
const PORT = 3741;
const APP_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  // Sólo Linux tiene línea base visual versionada: en cualquier otra
  // plataforma esto avisa que la comparación es informativa, y que la primera
  // corrida de un checkout limpio crea las capturas que falten sin fallar por
  // ello.
  globalSetup: "./tests/support/visual-baseline-global-setup.ts",
  // El Stop gate no compara las capturas propias: cada historia con UI las
  // cambia, y las revisa una persona en el job visual del PR.
  ignoreSnapshots: !!process.env.FABRICA_IGNORE_SNAPSHOTS,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: APP_URL,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      testIgnore: "**/demo.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    // El build demo (EXPO_PUBLIC_DEMO=1): solo la marca DEMO, en su puerto.
    {
      name: "demo",
      testMatch: "**/demo.spec.ts",
      use: { ...devices["Desktop Chrome"], baseURL: DEMO_URL },
    },
  ],
  webServer: [
    {
      // Expo web: la misma app con react-native-web, para que Playwright y el
      // ui-reviewer la vean. Es una aproximación de Android, no Android: lo
      // nativo se prueba con Maestro (.maestro/).
      command: `pnpm exec expo start --web --port ${PORT}`,
      url: APP_URL,
      // Off a propósito: si algo ya responde en esa URL, Playwright falla en
      // vez de adoptarlo. Un servidor ajeno en el puerto haría que la suite
      // compare baselines contra otra app. Para reusar el tuyo:
      // FABRICA_REUSE_SERVER=1.
      reuseExistingServer: !!process.env.FABRICA_REUSE_SERVER,
      timeout: 180_000,
      // La variable vacía: el proyecto base nunca hereda la del entorno.
      env: {
        CI: "1",
        EXPO_NO_TELEMETRY: "1",
        BROWSER: "none",
        EXPO_PUBLIC_DEMO: "",
        EXPO_PUBLIC_ARRIVAL_RADIUS_METERS: "",
        APP_VARIANT: "",
      },
    },
    {
      // El mismo Expo web con la marca DEMO, para el proyecto `demo`.
      command: `pnpm exec expo start --web --port ${DEMO_PORT}`,
      url: DEMO_URL,
      reuseExistingServer: !!process.env.FABRICA_REUSE_SERVER,
      timeout: 180_000,
      env: {
        CI: "1",
        EXPO_NO_TELEMETRY: "1",
        BROWSER: "none",
        EXPO_PUBLIC_DEMO: "1",
        EXPO_PUBLIC_ARRIVAL_RADIUS_METERS: "",
        // app.config.ts rechaza datos de prueba con el paquete de producción.
        APP_VARIANT: "demo",
      },
    },
  ],
});
