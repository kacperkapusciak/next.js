// Ported from test/e2e/app-dir/static-rsc-cache-components/static-rsc-cache-components.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('static-rsc-cache-components', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/static-rsc-cache-components/static-rsc-cache-components.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('is skipped', () => {})
    return
  }

  test('navigates to prerendered route without waiting for dynamic render', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    // Track elapsed time across the client navigation.
    await browser.evaluate('window.__navStart = performance.now()')

    await browser.locator('a[href="/alpha"]').click()

    await expect(browser.locator('#slug')).toHaveText('Hi alpha')

    const elapsed = await browser.evaluate<number>('performance.now() - window.__navStart')

    // The page has an intentional 2s delay in the Server Component.
    // If this were a dynamic render, navigation would take ~2s+.
    expect(elapsed).toBeLessThan(1500)
  })
})
