// Ported from test/e2e/app-dir/parallel-routes-catchall/parallel-routes-catchall.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const timeout = 30_000

test.describe('parallel-routes-catchall', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/parallel-routes-catchall/parallel-routes-catchall.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should match correctly when defining an explicit page & slot', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#slot')).toHaveText(/@slot default/, { timeout })

    await browser.locator('[href="/foo"]').click()

    // foo has defined a page route and a corresponding parallel slot
    // so we'd expect to see the custom slot content & the page content
    await expect(browser.locator('#children')).toHaveText(/foo/, { timeout })
    await expect(browser.locator('#slot')).toHaveText(/foo slot/, { timeout })
  })

  test('should match correctly when defining an explicit page but no slot', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#slot')).toHaveText(/@slot default/, { timeout })

    await browser.locator('[href="/bar"]').click()

    // bar has defined a slot but no page route
    // so we'd expect to see the catch-all slot & the page content
    await expect(browser.locator('#children')).toHaveText(/bar/, { timeout })
    await expect(browser.locator('#slot')).toHaveText(/slot catchall/, { timeout })
    await expect(browser.locator('#slot')).toHaveText(/catchall slot client component/, {
      timeout,
    })
  })

  test('should match correctly when defining an explicit slot but no page', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#slot')).toHaveText(/@slot default/, { timeout })

    await browser.locator('[href="/baz"]').click()

    // baz has defined a page route and a corresponding parallel slot
    // so we'd expect to see the custom slot content & the page content
    await expect(browser.locator('#children')).toHaveText(/main catchall/, { timeout })
    await expect(browser.locator('#slot')).toHaveText(/baz slot/, { timeout })
  })

  test('should match both the catch-all page & slot', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#slot')).toHaveText(/@slot default/, { timeout })

    await browser.locator('[href="/quux"]').click()

    // quux doesn't have a page or slot defined. It should use the catch-all for both
    await expect(browser.locator('#children')).toHaveText(/main catchall/, { timeout })
    await expect(browser.locator('#slot')).toHaveText(/slot catchall/, { timeout })
    await expect(browser.locator('#slot')).toHaveText(/catchall slot client component/, {
      timeout,
    })
  })
})
