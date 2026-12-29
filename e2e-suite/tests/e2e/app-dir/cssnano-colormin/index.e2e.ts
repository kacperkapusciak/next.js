// Ported from test/e2e/app-dir/cssnano-colormin/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('cssnano-colormin', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/cssnano-colormin/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not minify rgb colors to hsla', async ({ browser }) => {
    await openPage(browser, next, '/')
    const color = await browser.evaluate(
      () => window.getComputedStyle(document.querySelector('.foo')!).backgroundColor
    )
    expect(color).toBe('rgba(143, 101, 98, 0.43)')
  })
})
