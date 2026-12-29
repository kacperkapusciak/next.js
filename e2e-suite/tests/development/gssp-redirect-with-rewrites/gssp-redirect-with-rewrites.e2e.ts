// Ported from test/development/gssp-redirect-with-rewrites/gssp-redirect-with-rewrites.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('getServerSideProps redirects', () => {
  const next = createNextApp({
    source: 'test/development/gssp-redirect-with-rewrites/gssp-redirect-with-rewrites.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should use a client-side navigation for a rewritten URL', async ({ browser }) => {
    await openPage(browser, next, '/alias-to-main-content')

    await browser.evaluate('window.__SAME_PAGE = true')
    await browser.locator('#link-with-rewritten-url').click()
    await browser.locator('.refreshed').waitFor()

    expect(await browser.evaluate('window.__SAME_PAGE')).toBe(true)
  })

  test('should fallback to browser navigation for an unknown URL', async ({ browser }) => {
    await openPage(browser, next, '/alias-to-main-content')

    await browser.evaluate('window.__SAME_PAGE = true')
    await browser.locator('#link-unknown-url').click()

    await expect
      .poll(() => browser.evaluate('window.__SAME_PAGE'), { timeout: 3000 })
      .toBeFalsy()
  })
})
