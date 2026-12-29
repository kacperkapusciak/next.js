import type { E2EConfig } from 'e2e'
import { engine } from './support/engine.ts'

export default {
  tests: 'tests/**/*.e2e.ts',
  // The URL is a required placeholder: every file starts its own app on a free
  // port and opens it by absolute URL (support/next-app.ts).
  targets: [{ name: 'chromium', engine, app: { url: 'http://localhost:3000' } }],
  // `beforeAll` installs, builds and starts an isolated Next.js app.
  timeout: 240_000,
  cleanupTimeout: 60_000,
  actionTimeout: 10_000,
} satisfies E2EConfig
