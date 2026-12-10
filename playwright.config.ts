import { defineConfig, devices } from '@playwright/test';

/** Tests de bout en bout : l'app construite, servie comme sur GitHub Pages, sur téléphone et sur ordi. */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4173/appbudget/',
    serviceWorkers: 'block',
    trace: 'off',
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    // Sans animation de lancement (testée à part dans son propre test).
    reducedMotion: 'reduce',
  },
  projects: [
    { name: 'telephone', use: { ...devices['Pixel 7'] } },
    { name: 'ordi', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/appbudget/',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
