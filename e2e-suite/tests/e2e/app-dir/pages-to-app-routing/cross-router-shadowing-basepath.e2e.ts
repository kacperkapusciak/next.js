// Ported from test/e2e/app-dir/pages-to-app-routing/cross-router-shadowing-basepath.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// The same cross-router navigation must still reach the App Router page when
// the app is served under a `basePath`.
test.describe('pages-to-app-routing with cross-router shadowing under basePath', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/pages-to-app-routing/cross-router-shadowing-basepath.test.ts',
    setup: { files: fileRef('fixtures/cross-router-shadowing-basepath') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should client-navigate to the app route, not the shadowing pages dynamic route', async ({
    browser,
  }) => {
    // In dev the first request to a not-yet-registered dynamic route can return a
    // transient 404 (a cold-start race, observed flaking in CI). Warm the route up
    // with a direct request before driving the browser so the navigation is
    // deterministic.
    await expect
      .poll(async () => (await fetch(`${next.url}/base/en/some-page`)).status, { timeout: 3000 })
      .toBe(200)

    await openPage(browser, next, '/base/en/some-page')
    await expect(browser.locator('#page-title')).toHaveText('Pages Some Page: en')

    await browser.locator('#to-locale-about-link').click()

    await expect(async () => {
      expect(await browser.url()).toContain('/base/en/about')
      expect(await browser.locator('#page-title').textContent()).not.toBe('Pages Some Page: en')
    }).toPass({ timeout: 15_000 })

    await expect(browser.locator('#page-title')).toHaveText('App About: en')
  })
})
