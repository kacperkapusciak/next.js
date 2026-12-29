// Ported from test/e2e/app-dir/global-not-found/css/global-not-found-css.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { computedCss } from '../../../../../support/page.ts'

test.describe('global-not-found - css', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/global-not-found/css/global-not-found-css.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should include css for global-not-found properly', async ({ browser }) => {
    await openPage(browser, next, '/does-not-exist')

    // This css import is shared with `/` route's layout
    expect(await computedCss(browser, '.orange-text', 'color')).toBe('rgb(255, 165, 0)')

    // This css import is only used in the global-not-found convention
    expect(await computedCss(browser, '.blue-text', 'color')).toBe('rgb(0, 0, 255)')
  })
})
