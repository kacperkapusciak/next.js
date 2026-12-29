// Ported from test/e2e/app-dir/random-in-sass/random-in-sass.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('random-in-sass', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/random-in-sass/random-in-sass.test.ts',
    setup: { dependencies: { sass: 'latest' } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should work using browser', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('p').first()).toHaveText('Hello World')
    expect(
      await browser.evaluate(() => getComputedStyle(document.querySelector('p')!).color)
    ).toBe('rgb(0, 255, 0)')
  })
})
