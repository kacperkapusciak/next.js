// Ported from test/e2e/app-dir/scss/scss-mixins/scss-mixins.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { computedCss } from '../../../../../support/page.ts'

test.describe('Scss Mixins', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/scss/scss-mixins/scss-mixins.test.ts',
    setup: { dependencies: { sass: '1.72.0' } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should work using browser', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect(browser.locator('#the-title')).toHaveText('Hello World')
    expect(await computedCss(browser, '#the-title', 'z-index')).toBe('50')
  })
})
