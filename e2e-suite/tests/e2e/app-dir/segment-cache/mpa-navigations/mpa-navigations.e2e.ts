// Ported from test/e2e/app-dir/segment-cache/mpa-navigations/mpa-navigations.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

test.describe('segment cache (MPA navigations)', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/mpa-navigations/mpa-navigations.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('ppr is disabled', () => {})
    return
  }

  type ElementWithExpando = Element & { __expando?: boolean }

  test('triggers MPA navigation when navigating to a different root layout', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    // Set an expando on the html element so we can detect if the page
    // gets unloaded.
    await browser.evaluate(
      () => ((document.documentElement as ElementWithExpando).__expando = true)
    )

    // Navigate to a page with a different root layout.
    await browser.locator('a[href="/foo"]').click()

    // The expando should not be present because we did a full-page navigation.
    await expect
      .poll(
        () =>
          browser.evaluate(
            () => (document.documentElement as ElementWithExpando).__expando ?? null
          ),
        { timeout: 3_000 }
      )
      .toBe(null)
  })

  test(
    'triggers MPA navigation when navigating to a different root layout, ' +
      'during a navigation where a root param also changed',
    async ({ browser }) => {
      // Testing this scenario because a root param change alone does not
      // trigger an MPA navigation, but if an inner segment changes before the
      // root layout, then we should trigger an MPA navigation. This case is
      // handled slightly differently in the implementation than the case where
      // there's no root param change.
      await openPage(browser, next, '/foo')

      // Set an expando on the html element so we can detect if the page
      // gets unloaded.
      await browser.evaluate(
        () => ((document.documentElement as ElementWithExpando).__expando = true)
      )

      // Navigate to a page with a different root layout.
      await browser.locator('a[href="/bar/inner"]').click()

      // The expando should not be present because we did a full-page navigation.
      await expect
        .poll(
          () =>
            browser.evaluate(
              () => (document.documentElement as ElementWithExpando).__expando ?? null
            ),
          { timeout: 3_000 }
        )
        .toBe(null)
    }
  )
})
