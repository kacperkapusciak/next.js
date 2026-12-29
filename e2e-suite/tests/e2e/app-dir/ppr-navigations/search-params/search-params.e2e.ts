// Ported from test/e2e/app-dir/ppr-navigations/search-params/search-params.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../../support/gate.ts'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

// TODO(NAR-423): Migrate to Cache Components.
test.describe('search-params', { skip: forceGate('FIXME && prefetching') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/ppr-navigations/search-params/search-params.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('updates page data during a nav even if no shared layouts have changed (e.g. updating a search param on the current page)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    // Click a link that updates the current page's search params.
    await browser.locator('a').first().click()

    // Confirm that the page re-rendered with the new search params.
    const searchParamsContainer = browser.locator('#search-params')
    await searchParamsContainer.waitFor({ timeout: 5_000 })
    await expect(searchParamsContainer).toHaveText('Search params: {"blazing":"good"}')
  })
})
