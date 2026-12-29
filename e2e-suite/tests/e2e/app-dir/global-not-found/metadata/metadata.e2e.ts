// Ported from test/e2e/app-dir/global-not-found/metadata/metadata.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

test.describe('global-not-found - metadata', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/global-not-found/metadata/metadata.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render metadata of global-not-found for 404', async ({ browser }) => {
    // assert SSR metadata
    const $ = cheerio.load(await (await fetch(next.url + '/does-not-exist')).text())
    expect($('title').text()).toBe('global-not-found')
    expect($('meta[name="description"]').attr('content')).toBe('global-not-found description')
    // pick up static icon svg
    expect($('link[rel="icon"]').attr('type')).toBe('image/svg+xml')

    // assert hydrated metadata
    await openPage(browser, next, '/does-not-exist')
    await expect(browser.locator('title').first()).toHaveText('global-not-found')
    await expect(browser.locator('meta[name="description"]').first()).toHaveAttribute(
      'content',
      'global-not-found description'
    )
    // pick up static icon svg
    await expect(browser.locator('link[rel="icon"]').first()).toHaveAttribute(
      'type',
      'image/svg+xml'
    )
  })
})
