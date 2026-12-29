// Ported from test/e2e/app-dir/not-found-with-layout-and-group-not-found/index.test.ts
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

test.describe('app dir - not found with nested layouts and custom not-found', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/not-found-with-layout-and-group-not-found/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render the custom not-found page when notFound() is thrown from a page within the group', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await waitForNoRedbox(browser)
    await expect(browser.locator('h1#not-found-heading')).toHaveText('Group Not Found Page')
  })
})
