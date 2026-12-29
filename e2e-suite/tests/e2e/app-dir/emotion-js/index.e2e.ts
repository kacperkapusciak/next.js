// Ported from test/e2e/app-dir/emotion-js/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app dir - emotion-js', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/emotion-js/index.test.ts',
    setup: {
      dependencies: {
        '@emotion/react': 'latest',
        '@emotion/cache': 'latest',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render emotion-js css with compiler.emotion option correctly', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('h1')).toHaveText('Blue')
    await expect
      .poll(() => browser.evaluate(() => getComputedStyle(document.querySelector('h1')!).color), {
        timeout: 30_000,
      })
      .toBe('rgb(0, 0, 255)')

    await expect(browser.locator('p')).toHaveText('Red')
    await expect
      .poll(() => browser.evaluate(() => getComputedStyle(document.querySelector('p')!).color), {
        timeout: 30_000,
      })
      .toBe('rgb(255, 0, 0)')
  })
})
