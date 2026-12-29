// Ported from test/e2e/css-data-url-global-pages/css-data-url-global-pages.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe(
  'css-data-url-global-pages',
  {
    skip: process.env.IS_TURBOPACK_TEST
      ? false
      : 'CSS data urls are only supported in Turbopack',
  },
  () => {
    const next = createNextApp({
      source: 'test/e2e/css-data-url-global-pages/css-data-url-global-pages.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should apply styles from data url correctly', async ({ browser }) => {
      await openPage(browser, next, '/')

      await browser.locator('#styled').waitFor()
      const fontWeight = await browser.evaluate(
        () => getComputedStyle(document.querySelector('#styled')!).fontWeight
      )

      expect(fontWeight).toBe('700')
    })
  }
)
