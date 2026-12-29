// Ported from test/e2e/router-hash-navigation/router-hash-navigation.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('router hash navigation', () => {
  const next = createNextApp({
    source: 'test/e2e/router-hash-navigation/router-hash-navigation.test.ts',
    setup: {
      dependencies: {
        react: '19.3.0-canary-fef12a01-20260413',
        'react-dom': '19.3.0-canary-fef12a01-20260413',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('scrolls to top when href="/" and url already contains a hash', async ({ browser }) => {
    await openPage(browser, next, '/#section')
    await expect.poll(() => browser.evaluate(() => window.scrollY)).not.toBe(0)

    await browser.locator('#top-link').click()

    await expect.poll(() => browser.evaluate(() => window.scrollY)).toBe(0)
  })
})
