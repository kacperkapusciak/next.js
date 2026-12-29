// Ported from test/e2e/app-dir/not-found-with-nested-layouts/index.test.ts
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app dir - not found with nested layouts', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/not-found-with-nested-layouts/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render the custom not-found page when notFound() is thrown from a page', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    // `waitForNoRedbox` gives the redbox 5 s to appear.
    await setTimeout(5_000)
    expect(
      await browser
        .locator('nextjs-portal [aria-labelledby="nextjs__container_errors_label"]')
        .isVisible(),
      'no visible Redbox'
    ).toBe(false)
    await expect(browser.locator('h1#not-found-heading')).toHaveText('Custom Not Found Page')
  })
})
