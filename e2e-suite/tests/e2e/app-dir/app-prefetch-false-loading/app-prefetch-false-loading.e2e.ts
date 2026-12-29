// Ported from test/e2e/app-dir/app-prefetch-false-loading/app-prefetch-false-loading.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-prefetch-false-loading', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-prefetch-false-loading/app-prefetch-false-loading.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render loading for the initial render', async () => {
    const $ = cheerio.load(await (await fetch(next.url + '/en/testing')).text())

    expect($('#loading').text()).toBe('Loading...')
  })
  test('should not re-trigger loading state when navigating between pages that share a dynamic layout', async ({
    browser,
  }) => {
    const logStartIndex = (await next.get<string>('cliOutput')).length

    await openPage(browser, next, '/en/testing')
    const randomNumber = browser.locator('#random-number').first()
    await randomNumber.waitFor({ timeout: 5_000 })
    const initialRandomNumber = await randomNumber.textContent()
    const link = browser.locator('[href="/en/testing/test"]').first()
    await link.waitFor({ timeout: 5_000 })
    await link.click()
    expect(await browser.evaluate(() => !!document.querySelector('#loading'))).toBeFalsy()

    await expect
      .poll(() => browser.evaluate(() => !!document.querySelector('#nested-testing-page')), {
        timeout: 30_000,
      })
      .toBe(true)

    await randomNumber.waitFor({ timeout: 5_000 })
    const newRandomNumber = await randomNumber.textContent()

    expect(initialRandomNumber).toBe(newRandomNumber)

    // Deploy doesn't have access to runtime logs. This assertion is also redundant since if
    // the layout was re-fetched, the `no-store` on the random number would have resulted in a new value.
    // Keeping this here for consistency with the original test.
    if (process.env.NEXT_TEST_MODE !== 'deploy') {
      await expect
        .poll(
          async () =>
            (await next.get<string>('cliOutput'))
              .slice(logStartIndex)
              .split('re-fetching in layout').length - 1,
          { timeout: 30_000 }
        )
        .toBe(1)
    }
  })
})
