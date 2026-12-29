// Ported from test/development/app-dir/basic/basic.test.ts
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('basic app-dir tests', () => {
  const next = createNextApp({ source: 'test/development/app-dir/basic/basic.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should reload app pages without error', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.reload()
    await expect
      .poll(() => browser.evaluate<boolean>('window.__NEXT_HYDRATED === true'), {
        timeout: 30_000,
      })
      .toBe(true)

    // `waitForNoRedbox` gives the redbox 5 s to appear.
    await setTimeout(5_000)
    expect(
      await browser
        .locator('nextjs-portal [aria-labelledby="nextjs__container_errors_label"]')
        .isVisible()
    ).toBe(false)
  })
})
