// Ported from test/e2e/hello-world/hello-world.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

// increment to trigger deploy tests: v1
test.describe('hello-world', () => {
  const next = createNextApp({
    source: 'test/e2e/hello-world/hello-world.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Recommended for tests that check HTML. Cheerio is a HTML parser that has a jQuery like API.
  test('should work using cheerio', async () => {
    const $ = cheerio.load(await (await fetch(next.url + '/')).text())
    expect($('p').text()).toBe('hello world')
  })

  // Recommended for tests that need a full browser
  test('should work using browser', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('p').first()).toHaveText('hello world')
  })

  // In case you need the full HTML. Can also use $.html() with cheerio.
  test('should work with html', async () => {
    const html = await (await fetch(next.url + '/')).text()
    expect(html).toContain('hello world')
  })

  // In case you need to test the response object
  test('should work with fetch', async () => {
    const res = await fetch(next.url + '/')
    const html = await res.text()
    expect(html).toContain('hello world')
  })
})
