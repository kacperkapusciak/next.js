// Ported from test/e2e/app-dir/initial-css-order/initial-css-order.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('initial-css-order', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/initial-css-order/initial-css-order.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should serve styles in the correct order for the page', async ({ browser }) => {
    await openPage(browser, next, '/')

    expect(
      await browser.evaluate(
        () => getComputedStyle(document.querySelector('body')!).backgroundColor
      )
    ).toBe('rgb(0, 128, 0)')
  })

  test('should serve styles in the correct order for global-not-found', async ({ browser }) => {
    await openPage(browser, next, '/404')

    expect(
      await browser.evaluate(
        () => getComputedStyle(document.querySelector('body')!).backgroundColor
      )
    ).toBe('rgb(255, 0, 0)')
  })
})
