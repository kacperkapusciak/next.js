// Ported from test/e2e/app-dir/reexport-client-component-metadata/reexport-client-component-metadata.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-dir - reexport-client-component-metadata', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/reexport-client-component-metadata/reexport-client-component-metadata.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render the page metadata if override', async ({ browser }) => {
    const $ = cheerio.load(await (await fetch(next.url + '/override')).text())
    expect($('title').text()).toBe('Page 1')
    expect($('meta[name="description"]').attr('content')).toBe('Page 1 Description')

    await openPage(browser, next, '/override')
    await expect(browser).toHaveTitle('Page 1')
    await expect(browser.locator('meta[name="description"]').first()).toHaveAttribute(
      'content',
      'Page 1 Description'
    )
  })

  test('should render the layout metadata if not override', async ({ browser }) => {
    const $ = cheerio.load(await (await fetch(next.url + '/no-override')).text())
    expect($('title').text()).toBe('Root Layout')
    expect($('meta[name="description"]').attr('content')).toBe('Root Description')

    await openPage(browser, next, '/no-override')
    await expect(browser).toHaveTitle('Root Layout')
    await expect(browser.locator('meta[name="description"]').first()).toHaveAttribute(
      'content',
      'Root Description'
    )
  })
})
