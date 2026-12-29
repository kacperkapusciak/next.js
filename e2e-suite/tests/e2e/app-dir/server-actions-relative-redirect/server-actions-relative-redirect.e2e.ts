// Ported from test/e2e/app-dir/server-actions-relative-redirect/server-actions-relative-redirect.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

async function expectLoadedPage(browser: Browser, text: string) {
  const loaded = browser.locator('#page-loaded')
  await loaded.waitFor({ timeout: 10_000 })
  await expect(loaded).toHaveText(text, { timeout: 3000 })
}

test.describe('server-actions-relative-redirect', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/server-actions-relative-redirect/server-actions-relative-redirect.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should work with relative redirect', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#relative-redirect').click()

    await expectLoadedPage(browser, 'hello nested page')
  })

  test('should work with absolute redirect', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#absolute-redirect').click()

    await expectLoadedPage(browser, 'hello nested page')
  })

  test('should work with relative redirect from subdir', async ({ browser }) => {
    await openPage(browser, next, '/subdir')
    await browser.locator('#relative-subdir-redirect').click()

    await expectLoadedPage(browser, 'hello subdir nested page')
  })

  test('should work with absolute redirect from subdir', async ({ browser }) => {
    await openPage(browser, next, '/subdir')
    await browser.locator('#absolute-subdir-redirect').click()

    await expectLoadedPage(browser, 'hello nested page')
  })

  test('should work with multi-level relative redirect from subdir', async ({ browser }) => {
    await openPage(browser, next, '/subdir')
    await browser.evaluate('window.notReloaded = true')
    await browser.locator('#multi-relative-subdir-redirect').click()

    await expectLoadedPage(browser, 'hello nested page')

    expect(await browser.evaluate('window.notReloaded')).toBe(true)
  })
})
