// Ported from test/e2e/app-dir/css-modules-rsc-postcss/css-modules-rsc-postcss.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { computedCss } from '../../../../support/page.ts'

test.describe('css-modules-rsc-postcss', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/css-modules-rsc-postcss/css-modules-rsc-postcss.test.ts',
    setup: {
      dependencies: {
        'postcss-nested': '4.2.1',
        sass: 'latest',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should compile successfully and apply the correct styles', async ({ browser }) => {
    await openPage(browser, next, '/')

    for (const selector of ['p', 'span']) {
      await browser.locator(selector).first().waitFor()
      expect(await computedCss(browser, selector, 'color')).toBe('rgb(0, 128, 0)')
    }
  })
})
