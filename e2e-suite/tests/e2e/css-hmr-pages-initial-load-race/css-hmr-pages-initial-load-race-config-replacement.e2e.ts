// Ported from test/e2e/css-hmr-pages-initial-load-race/css-hmr-pages-initial-load-race-config-replacement.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { assertCssHmrStartupRecovery } from '../css-hmr-initial-load-race/css-hmr-startup-recovery.util.ts'

// This case edits the configuration and observes development HMR.
test.describe('css-hmr-pages-initial-load-race', { skip: forceGate('dev && turbopack') }, () => {
  const next = createNextApp({
    source:
      'test/e2e/css-hmr-pages-initial-load-race/css-hmr-pages-initial-load-race-config-replacement.test.ts',
  })
  test.beforeAll(async () => {
    await next.start()
    // The dev server logs that it is ready before it watches the config file.
    // Complete a render on the original server before editing the config.
    await (await fetch(next.url + '/')).text()
  })
  test.afterAll(() => next.stop())

  test('establishes a fresh global baseline after configuration replacement', async ({
    browser,
  }) => {
    const originalConfig = await next.call<string>('readFile', 'next.config.ts')
    try {
      await next.patchFile(
        'next.config.ts',
        `export default {
          async headers() {
            return [{ source: '/:path*', headers: [{ key: 'x-observer-config', value: 'replaced' }] }]
          }
        }`
      )
      await expect(async () => {
        const response = await fetch(next.url + '/')
        expect(response.status).toBe(200)
        expect(response.headers.get('x-observer-config')).toBe('replaced')
      }).toPass({ timeout: 30_000 })
      await assertCssHmrStartupRecovery(browser, next, '/', 'global.css')
    } finally {
      await next.patchFile('next.config.ts', originalConfig)
    }
  })
})
