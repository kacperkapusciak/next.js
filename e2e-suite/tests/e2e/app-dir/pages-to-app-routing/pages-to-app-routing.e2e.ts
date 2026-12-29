// Ported from test/e2e/app-dir/pages-to-app-routing/pages-to-app-routing.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('pages-to-app-routing', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/pages-to-app-routing/pages-to-app-routing.test.ts',
    setup: { files: fileRef('fixtures/default') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should client-navigate from a pages route to an app route', async ({ browser }) => {
    // In dev the first request to a not-yet-registered dynamic route can return a
    // transient 404 (a cold-start race, observed flaking in CI). Warm the route up
    // with a direct request before driving the browser so the navigation is
    // deterministic.
    await expect
      .poll(async () => (await fetch(next.url + '/abc')).status, { timeout: 3000 })
      .toBe(200)

    await openPage(browser, next, '/abc')
    await expect(browser.locator('#params')).toHaveText('Params: {"slug":"abc"}')

    await browser.locator('#to-about-link').click()
    await browser.locator('#app-page').waitFor({ timeout: 10_000 })

    await expect(browser.locator('#app-page')).toHaveText('About')
  })
})
