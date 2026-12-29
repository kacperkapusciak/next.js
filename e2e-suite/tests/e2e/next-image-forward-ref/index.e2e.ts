// Ported from test/e2e/next-image-forward-ref/index.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const imageOpacity = (browser: Browser) =>
  browser.evaluate(() => Number(getComputedStyle(document.querySelector('#img')!).opacity))

// TODO(deploy-test-completion): Remove this suite from the deploy manifest.
// It was excluded as a known deploy failure without a documented root cause.
test.describe('next-image-forward-ref', () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-forward-ref/index.test.ts',
    setup: {
      files: fileRef('app'),
      dependencies: {
        'framer-motion': '7.6.9',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('allows framer-motion to animate opacity', async ({ browser }) => {
    await openPage(browser, next, '/framer-motion')
    await browser.locator('#img').waitFor({ timeout: 5000 })
    expect(await imageOpacity(browser)).toBeCloseTo(1)
    await browser.locator('#img').click()
    await expect.poll(() => imageOpacity(browser), { timeout: 3000 }).toBeCloseTo(0)
  })
})
