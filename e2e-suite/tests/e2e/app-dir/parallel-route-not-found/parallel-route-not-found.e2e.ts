// Ported from test/e2e/app-dir/parallel-route-not-found/parallel-route-not-found.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

function runParallelRouteNotFoundTests(parallelRouteMetadata: boolean) {
  const next = createNextApp({
    source: 'test/e2e/app-dir/parallel-route-not-found/parallel-route-not-found.test.ts',
    setup: {
      nextConfig: {
        experimental: {
          parallelRouteMetadata,
        },
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // TODO: adjust the test to work with the new error
  test.skip('should handle a layout that attempts to render a missing parallel route', async ({
    browser,
  }) => {
    await openPage(browser, next, '/no-bar-slot', { recordLogs: true })
    const logs = await browserLogs(browser)
    await expect(browser.locator('body').first()).toContainText('This page could not be found')
    const warnings = logs.filter((log) => log.source === 'warning')
    if (isNextDev) {
      expect(warnings.length).toBe(1)
      expect(warnings[0].message).toContain(
        'No default component was found for a parallel route rendered on this page'
      )
      expect(warnings[0].message).toContain('Missing slots: @bar')
    } else {
      expect(warnings.length).toBe(0)
    }
  })

  // TODO: adjust the test to work with the new error
  test.skip('should handle multiple missing parallel routes', async ({ browser }) => {
    await openPage(browser, next, '/both-slots-missing', { recordLogs: true })
    const logs = await browserLogs(browser)

    await expect(browser.locator('body').first()).toContainText('This page could not be found')

    const warnings = logs.filter((log) => log.source === 'warning')
    if (isNextDev) {
      expect(warnings.length).toBe(1)
      expect(warnings[0].message).toContain(
        'No default component was found for a parallel route rendered on this page'
      )
      expect(warnings[0].message).toContain('Missing slots: @bar, @foo')
    } else {
      expect(warnings.length).toBe(0)
    }
  })

  test('should not include any parallel route warnings for a deliberate notFound()', async ({
    browser,
  }) => {
    await openPage(browser, next, '/has-both-slots/not-found-error', { recordLogs: true })
    const logs = await browserLogs(browser)

    await expect(browser.locator('body').first()).toContainText('This page could not be found')

    const warnings = logs.filter((log) => log.source === 'warning')
    expect(warnings.length).toBe(0)
  })

  test('should render the page & slots if all parallel routes are found', async ({ browser }) => {
    await openPage(browser, next, '/has-both-slots', { recordLogs: true })
    const logs = await browserLogs(browser)

    await expect(browser.locator('body').first()).toContainText('Has Both Slots')
    await expect(browser.locator('body').first()).toContainText('@foo slot')
    await expect(browser.locator('body').first()).toContainText('@bar slot')

    const warnings = logs.filter((log) => log.source === 'warning')
    expect(warnings.length).toBe(0)
  })

  test('should handle `notFound()` in generateMetadata on a page that also renders a parallel route', async ({
    browser,
  }) => {
    await openPage(browser, next, '/not-found-metadata/page-error')

    // The page's `generateMetadata` function threw a `notFound()` error,
    // so we should see the not found page.
    await expect(browser.locator('body').first()).toContainText('Custom Not Found!')
  })

  if (parallelRouteMetadata) {
    test('should throw `notFound()` from a rendered slot outlet', async ({ browser }) => {
      await openPage(browser, next, '/not-found-metadata/slot-error')

      // The rendered @bar outlet is outside the children route that owns the
      // custom not-found boundary, so the error reaches the global boundary.
      await expect(browser.locator('body').first()).toContainText('This page could not be found')
    })

    test('should handle `notFound()` in a slot with no `children` slot', async ({ browser }) => {
      await openPage(browser, next, '/not-found-metadata/no-page')

      // The slot's `generateMetadata` function threw a `notFound()` error,
      // so we should see the not found page.
      await expect(browser.locator('body').first()).toContainText('Custom Not Found!')
    })
  } else {
    test('should handle `notFound()` in a slot', async ({ browser }) => {
      await openPage(browser, next, '/not-found-metadata/slot-error')

      // The page's `generateMetadata` function threw a `notFound()` error,
      // so we should see the not found page.
      await expect(browser.locator('body').first()).toContainText('Custom Not Found!')
    })
  }

  if (isNextDev) {
    test('should not log any warnings for a regular not found page', async ({ browser }) => {
      await openPage(browser, next, '/this-page-doesnt-exist', { recordLogs: true })
      const logs = await browserLogs(browser)
      await expect(browser.locator('body').first()).toContainText('This page could not be found')
      const warnings = logs.filter((log) => log.source === 'warning')
      expect(warnings.length).toBe(0)
    })
  }
}

for (const parallelRouteMetadata of [false, true]) {
  test.describe(`parallel-route-not-found (parallelRouteMetadata: ${parallelRouteMetadata})`, () => {
    runParallelRouteNotFoundTests(parallelRouteMetadata)
  })
}
