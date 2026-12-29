// Ported from test/e2e/app-dir/prefetching-not-found/prefetching-not-found.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('prefetching-not-found', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/prefetching-not-found/prefetching-not-found.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should correctly navigate to/from a global 404 page when following links with prefetch=auto', async ({
    browser,
  }) => {
    const heading = browser.locator('h1').first()
    const body = browser.locator('body')

    await openPage(browser, next, '/')
    await expect(heading).toHaveText('Home Page')

    await browser.locator("[href='/fake-link']").first().click()

    await expect(body).toContainText('This page could not be found.', { timeout: 3_000 })

    await browser.locator("[href='/']").first().click()

    await expect(heading).toHaveText('Home Page', { timeout: 3_000 })

    // Assert the same behavior, but starting at the not found page. This is to
    // ensure that when we seed the prefetch cache, we don't have any cache
    // collisions that would cause the not-found page to remain rendered when
    // following a link to the home page.
    await openPage(browser, next, '/fake-link')
    await expect(body).toContainText('This page could not be found.')

    await browser.locator("[href='/']").first().click()

    await expect(heading).toHaveText('Home Page', { timeout: 3_000 })
  })
})
