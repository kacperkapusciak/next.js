// Ported from test/e2e/app-dir/binary/rsc-binary.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('RSC binary serialization', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/binary/rsc-binary.test.ts',
    setup: { dependencies: { 'server-only': 'latest' } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should correctly encode/decode binaries and hydrate', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect(async () => {
      const content = await browser.locator('body').textContent()

      expect(content).toContain('utf8 binary: hello')
      expect(content).toContain('arbitrary binary: 255,0,1,2,3')
      expect(content).toContain('hydrated: true')
    }).toPass({ timeout: 30_000 })
  })
})
