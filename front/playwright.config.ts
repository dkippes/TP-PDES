import { defineConfig } from '@playwright/test'
import { defineBddConfig } from 'playwright-bdd'

const baseURL = 'http://localhost:15174'
const testDir = defineBddConfig({ features: 'e2e/compra-valoracion.feature', steps: 'e2e/compra-valoracion.steps.ts' })

export default defineConfig({
  testDir,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL, channel: 'chrome', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run dev -- --host localhost --port 15174 --strictPort',
    url: baseURL,
    env: { VITE_API_URL: baseURL },
  },
})
