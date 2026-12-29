// Ported from test/e2e/app-dir/global-not-found/cache-components/cache-components.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

test.describe('global-not-found - cache-components', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/global-not-found/cache-components/cache-components.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render global-not-found for 404 routes', async () => {
    await fetch(next.url + '/does-not-exist')
    expect(await next.get<string>('cliOutput')).not.toContain(
      'did not produce a static shell and Next.js was unable to determine a reason. This is a bug in Next.js'
    )
  })

  test('should render not-found boundary when calling notFound() in a page', async ({
    browser,
  }) => {
    await openPage(browser, next, '/action')
    // submit form with #not-found-btn button
    await browser.locator('#not-found-btn').first().click()

    await browser.locator('h1').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('h1').first()).toHaveText('Global Not Found', { timeout: 3_000 })
    expect(await next.get<string>('cliOutput')).not.toContain(
      'did not produce a static shell and Next.js was unable to determine a reason. This is a bug in Next.js'
    )
  })
})
