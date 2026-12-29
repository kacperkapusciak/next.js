// Ported from test/e2e/app-dir/parallel-routes-not-found/parallel-routes-not-found.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('parallel-routes-and-interception', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/parallel-routes-not-found/parallel-routes-not-found.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // TODO: revisit the error for missing parallel routes slot
  test('should not render the @children slot when the @slot is not found', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    // we make sure the page is available through navigating
    await expect(browser.locator('body')).toContainText('This page could not be found')

    // we also check that the #children-slot id is not present
    expect(
      await browser.evaluate(() => !!document.querySelector('#children-slot'))
    ).toBe(false)
    // TODO: the fact that the title on the client (in hydration data) disagrees with the title SSRd
    // when cache components is off is a sign we don't have coherent handling of notFound titles
    // This test now asserts the prod client title in next start that would actually be observed
    // by site visitors post hydration.
    await expect
      .poll(() => browser.evaluate(() => document.title), { timeout: 3_000 })
      .toBe('404: This page could not be found.')
  })

  test('should render the title once for the non-existed route', async ({ browser }) => {
    await openPage(browser, next, '/non-existed')

    // FIXME: (metadata), the title should only be rendered once and using the not-found title
    expect(await browser.locator('title').count()).toBe(3)
  })
})
