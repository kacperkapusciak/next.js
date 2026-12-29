// Ported from test/e2e/app-dir/not-found/css-precedence/index.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

const expectGreenBackground = (browser: Browser, selector: string) =>
  expect
    .poll(
      () =>
        browser.evaluate(
          (target: string) => getComputedStyle(document.querySelector(target)!).backgroundColor,
          selector
        ),
      { timeout: 30_000 }
    )
    .toBe('rgb(0, 128, 0)')

test.describe('not-found app dir css', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/not-found/css-precedence/index.test.ts',
    setup: { dependencies: { sass: 'latest' } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should load css while navigation between not-found and page', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expectGreenBackground(browser, '#go-to-404')
    await browser.locator('#go-to-404').click()
    await browser.locator('#go-to-index').waitFor({ timeout: 10_000 })
    await expectGreenBackground(browser, '#go-to-index')
    await browser.locator('#go-to-index').click()
    await browser.locator('#go-to-404').waitFor({ timeout: 10_000 })
    await expectGreenBackground(browser, '#go-to-404')
  })
})
