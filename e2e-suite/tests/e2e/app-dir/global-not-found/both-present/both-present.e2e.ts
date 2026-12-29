// Ported from test/e2e/app-dir/global-not-found/both-present/both-present.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

test.describe('global-not-found - both-present', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/global-not-found/both-present/both-present.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render global-not-found for 404 routes', async ({ browser }) => {
    const $ = cheerio.load(await (await fetch(next.url + '/does-not-exist')).text())
    expect($('html').attr('data-global-not-found')).toBe('true')
    expect($('#global-error-title').text()).toBe('global-not-found')

    await openPage(browser, next, '/does-not-exist')
    await expect(browser.locator('#global-error-title')).toHaveText('global-not-found')
    await expect(browser.locator('html')).toHaveAttribute('data-global-not-found', 'true')
  })

  test('should render not-found boundary when calling notFound() in a page', async ({
    browser,
  }) => {
    await openPage(browser, next, '/call-not-found')
    await expect(browser.locator('#not-found-boundary')).toHaveText('not-found.js')
    expect(await browser.locator('html').getAttribute('data-global-not-found')).toBeNull()
  })
})
