// Ported from test/development/app-dir/hmr-asset-prefix-full-url/asset-prefix.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-dir assetPrefix full URL', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/hmr-asset-prefix-full-url/asset-prefix.test.ts',
    setup: { skipStart: true, forcedPort: 'random' },
  })

  test.beforeAll(async () => {
    await next.start()
    const port = await next.get<string>('forcedPort')
    await next.patchFile(
      'next.config.js',
      `module.exports = { assetPrefix: 'http://localhost:${port}' }`
    )
    await next.call('start')
  })
  test.afterAll(() => next.stop())

  test('should not break HMR when asset prefix set to full URL', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('p').first()).toHaveText('before edit')

    await next.patchFile('app/page.tsx', (content) => {
      return content!.replace('before', 'after')
    })

    await expect(browser.locator('p').first()).toHaveText('after edit', { timeout: 3_000 })
  })
})
