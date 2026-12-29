// Ported from test/e2e/app-dir/webpack-loader-trailing-slash/webpack-loader-trailing-slash.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('webpack-loader-trailing-slash', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/webpack-loader-trailing-slash/webpack-loader-trailing-slash.test.ts',
    setup: {
      dependencies: {
        events: '3.3.0',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('tracks a loader dependency required with a trailing slash', async ({ browser }) => {
    const $ = cheerio.load(await (await fetch(next.url + '/')).text())
    expect($('#message').text()).toBe('hello from the loader')
    await openPage(browser, next, '/')
    await expect(browser.locator('#message')).toHaveText('hello from the loader')
  })
})
