// Ported from test/e2e/link-with-api-rewrite/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('link-with-api-rewrite', () => {
  const next = createNextApp({
    source: 'test/e2e/link-with-api-rewrite/index.test.ts',
    setup: {
      files: {
        pages: fileRef('app/pages'),
        'next.config.js': fileRef('app/next.config.js'),
      },
      dependencies: {},
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should perform hard navigation for rewritten urls', async ({ browser }) => {
    await openPage(browser, next, '/')

    // Click the link on the page, we expect that there will be a hard
    // navigation later (we do this be checking that the window global is
    // unset).
    await browser.evaluate('window.beforeNav = "hi"')
    await browser.locator('#rewrite').click()
    await expect(async () => {
      expect(await browser.evaluate('window.beforeNav')).not.toEqual('hi')
    }).toPass({ timeout: 3_000 })

    // Check to see that we were in fact navigated to the correct page.
    const pathname = await browser.evaluate('window.location.pathname')
    expect(pathname).toBe('/some/route/for')

    // Check to see that the resulting data is coming from the right endpoint.
    await expect(browser.locator('html')).toHaveText('{"from":"/some/route/for"}')
  })

  test('should perform hard navigation for direct urls', async ({ browser }) => {
    await openPage(browser, next, '/')

    // Click the link on the page, we expect that there will be a hard
    // navigation later (we do this be checking that the window global is
    // unset).
    await browser.evaluate('window.beforeNav = "hi"')
    await browser.locator('#direct').click()
    await expect(async () => {
      expect(await browser.evaluate('window.beforeNav')).not.toEqual('hi')
    }).toPass({ timeout: 3_000 })

    // Check to see that we were in fact navigated to the correct page.
    const pathname = await browser.evaluate('window.location.pathname')
    expect(pathname).toBe('/api/json')

    // Check to see that the resulting data is coming from the right endpoint.
    await expect(browser.locator('html')).toHaveText('{"from":""}')
  })
})
