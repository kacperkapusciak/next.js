// Ported from test/e2e/next-dynamic-css/next-dynamic-css.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { computedCss } from '../../../support/page.ts'

async function expectBackgroundColor(browser: Browser, selector: string, color: string) {
  await browser.locator(selector).first().waitFor({ timeout: 5_000 })
  expect(await computedCss(browser, selector, 'background-color')).toContain(color)
}

test.describe('next/dynamic css', () => {
  const next = createNextApp({
    source: 'test/e2e/next-dynamic-css/next-dynamic-css.test.ts',
    setup: {
      dependencies: {
        sass: 'latest',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should load a Pages Router page correctly', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expectBackgroundColor(browser, '#__next div:nth-child(2)', '221, 221, 221')

    expect(await browser.evaluate('document.documentElement.innerHTML')).toContain(
      'Where does it come from?'
    )
  })

  test('should load a App Router page correctly', async ({ browser }) => {
    await openPage(browser, next, '/test-app')

    await expectBackgroundColor(browser, 'body div:nth-child(3)', '221, 221, 221')

    expect(await browser.evaluate('document.documentElement.innerHTML')).toContain(
      'Where does it come from?'
    )
  })
})
