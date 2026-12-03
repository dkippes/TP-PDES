import { defineConfig } from '@playwright/test'

const baseURL = 'http://localhost:15174'

export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL, channel: 'chrome', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run dev -- --host localhost --port 15174 --strictPort',
    url: baseURL,
    env: { VITE_API_URL: baseURL },
  },
})
