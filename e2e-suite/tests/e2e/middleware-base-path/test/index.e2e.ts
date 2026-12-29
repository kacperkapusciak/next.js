// Ported from test/e2e/middleware-base-path/test/index.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Middleware base tests', () => {
  const next = createNextApp({
    source: 'test/e2e/middleware-base-path/test/index.test.ts',
    setup: {
      files: {
        pages: fileRef('../app/pages'),
        'middleware.js': fileRef('../app/middleware.js'),
        'next.config.js': fileRef('../app/next.config.js'),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should execute from absolute paths', async ({ browser }) => {
    await openPage(browser, next, '/redirect-with-basepath')
    expect(await browser.evaluate(() => window.location.pathname)).toBe(
      '/root/redirect-with-basepath'
    )

    const res = await fetch(next.url + '/root/redirect-with-basepath')
    const html = await res.text()
    const $ = cheerio.load(html)
    expect($('.title').text()).toBe('About Page')
  })

  test('router.query must exist when Link clicked page routing', async ({ browser }) => {
    await openPage(browser, next, '/root')
    await browser.locator('#go-to-hello-world-anchor').click()
    await expect(browser.locator('#route-name')).toContainText('hello-world')
  })

  test('should allow client-side navigation to the root', async ({ browser }) => {
    await openPage(browser, next, '/root/other')
    await browser.locator('#go-to-home').click()
    await expect(browser.locator('.title')).toContainText('Hello World', { timeout: 10_000 })
  })
})
