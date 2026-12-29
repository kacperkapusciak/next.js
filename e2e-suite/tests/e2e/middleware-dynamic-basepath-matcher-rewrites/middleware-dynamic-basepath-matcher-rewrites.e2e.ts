// Ported from test/e2e/middleware-dynamic-basepath-matcher-rewrites/middleware-dynamic-basepath-matcher-rewrites.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('middleware-dynamic-basepath-matcher-rewrites', () => {
  const next = createNextApp({
    source:
      'test/e2e/middleware-dynamic-basepath-matcher-rewrites/middleware-dynamic-basepath-matcher-rewrites.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('preserves router.query on client-side navigation to a catch-all page', async ({
    browser,
  }) => {
    await openPage(browser, next, '/docs')
    await browser.locator('#catchall-link').click()

    await expect(browser.locator('#page-title')).toHaveText('CatchAll', { timeout: 3_000 })

    await expect(browser.locator('#query-path')).toHaveText('["first"]')
  })
})
