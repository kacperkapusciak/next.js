// Ported from test/e2e/app-dir/interception-middleware-rewrite/interception-middleware-rewrite.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// The old `check()` helper: 30 tries, one second apart.
const check = { timeout: 30_000 }

test.describe('interception-middleware-rewrite', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/interception-middleware-rewrite/interception-middleware-rewrite.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should support intercepting routes with a middleware rewrite', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect(browser.locator('#children')).toHaveText('root', check)

    await expect
      .poll(
        async () => {
          await browser.locator('[href="/feed"]').click()
          return browser.locator('#modal').textContent()
        },
        { ...check, intervals: [1_000] }
      )
      .toBe('intercepted')

    await expect
      .poll(
        async () => {
          await browser.reload()
          return browser.locator('#children').textContent()
        },
        { ...check, intervals: [1_000] }
      )
      .toBe('not intercepted')

    await expect(browser.locator('#modal')).toHaveText('default', check)
  })

  test('should continue to work after using browser back button and following another intercepting route', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#children')).toHaveText('root', check)

    await browser.locator('[href="/photos/1"]').click()
    await expect(browser.locator('#modal')).toHaveText('Intercepted Photo ID: 1', check)
    await browser.back()
    await browser.locator('[href="/photos/2"]').click()
    await expect(browser.locator('#modal')).toHaveText('Intercepted Photo ID: 2', check)
  })

  test('should continue to show the intercepted page when revisiting it', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#children')).toHaveText('root', check)

    await browser.locator('[href="/photos/1"]').click()

    // we should be showing the modal and not the page
    await expect(browser.locator('#modal')).toHaveText('Intercepted Photo ID: 1', check)

    await browser.reload()

    // page should show after reloading the browser
    await expect(browser.locator('#children')).toHaveText('Page Photo ID: 1', check)

    // modal should no longer be showing
    await expect(browser.locator('#modal')).toHaveText('default', check)

    await browser.back()

    // revisit the same page that was intercepted
    await browser.locator('[href="/photos/1"]').click()

    // ensure that we're still showing the modal and not the page
    await expect(browser.locator('#modal')).toHaveText('Intercepted Photo ID: 1', check)

    // page content should not have changed
    await expect(browser.locator('#children')).toHaveText('root', check)
  })
})
