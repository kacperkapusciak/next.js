// Ported from test/e2e/geist-font/geist-font.test.ts
import { setTimeout as wait } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('geist-font', () => {
  const next = createNextApp({
    source: 'test/e2e/geist-font/geist-font.test.ts',
    setup: {
      dependencies: {
        geist: 'latest',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should work with geist font in pages router', async ({ browser }) => {
    await openPage(browser, next, '/foo')

    // `waitForNoRedbox` gives the redbox 5 s to appear before checking.
    await wait(5000)
    const redbox = browser.locator(
      'nextjs-portal [aria-labelledby="nextjs__container_errors_label"]'
    )
    expect(await redbox.isVisible()).toBe(false)
    await expect(browser.locator('p').first()).toHaveText('Foo page')
  })
})
