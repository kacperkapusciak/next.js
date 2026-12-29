// Ported from test/e2e/app-dir/metadata-route-like-pages/metadata-route-like-pages.test.ts
import { setTimeout as waitFor } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const redbox = 'nextjs-portal [aria-labelledby="nextjs__container_errors_label"]'

// `waitForNoRedbox` gives the redbox 5 s to appear before checking.
async function waitForNoRedbox(browser: Browser) {
  await waitFor(5000)
  expect(await browser.locator(redbox).isVisible()).toBe(false)
}

test.describe('metadata-route-like-pages', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/metadata-route-like-pages/metadata-route-like-pages.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should able to visit sitemap page', async ({ browser }) => {
    await openPage(browser, next, '/sitemap')
    await waitForNoRedbox(browser)
    await expect(browser.locator('h1')).toHaveText('Sitemap')
  })

  test('should able to visit icon page', async ({ browser }) => {
    await openPage(browser, next, '/icon')
    await waitForNoRedbox(browser)
    await expect(browser.locator('h1')).toHaveText('Icon')
  })
})
