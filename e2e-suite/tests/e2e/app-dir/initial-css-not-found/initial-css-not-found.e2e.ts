// Ported from test/e2e/app-dir/initial-css-not-found/initial-css-not-found.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('initial-css-not-found', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/initial-css-not-found/initial-css-not-found.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Regression test for a bug where the existence of a not-found page would prevent the css from being discovered.
  // See https://github.com/vercel/next.js/issues/77861 and https://github.com/vercel/next.js/issues/79535
  test('should serve styles', async ({ browser }) => {
    await openPage(browser, next, '/')

    // Simply check that our css was served and applied.
    expect(
      await browser.evaluate(() => window.getComputedStyle(document.querySelector('body')!).color)
    ).toBe('rgb(255, 0, 0)')
  })
})
