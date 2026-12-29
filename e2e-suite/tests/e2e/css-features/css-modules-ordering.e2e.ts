// Ported from test/e2e/css-features/css-modules-ordering.test.ts
// Sandbox: webpack
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const skip = process.env.IS_TURBOPACK_TEST
  ? 'the source skips useLightningcss under Turbopack'
  : false

async function checkGreenButton(browser: Browser) {
  await browser.locator('#link-other').waitFor({ timeout: 5_000 })
  const titleColor = await browser.evaluate(() => {
    const el = document.querySelector('#link-other')
    return el ? window.getComputedStyle(el).backgroundColor : ''
  })
  expect(titleColor).toBe('rgb(0, 255, 0)')
}

async function checkPinkButton(browser: Browser) {
  await browser.locator('#link-index').waitFor({ timeout: 5_000 })
  const titleColor = await browser.evaluate(() => {
    const el = document.querySelector('#link-index')
    return el ? window.getComputedStyle(el).backgroundColor : ''
  })
  expect(titleColor).toBe('rgb(255, 105, 180)')
}

// https://github.com/vercel/next.js/issues/12343
test.describe('Basic CSS Modules Ordering', () => {
  for (const useLightningcss of [true, false]) {
    test.describe(`useLightningcss(${useLightningcss})`, { skip }, () => {
      const next = createNextApp({
        source: 'test/e2e/css-features/css-modules-ordering.test.ts',
        setup: {
          files: fileRef('fixtures/next-issue-12343'),
          nextConfig: {
            experimental: {
              useLightningcss,
            },
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should have correct color on index page (on load)', async ({ browser }) => {
        await openPage(browser, next, '/')
        await checkGreenButton(browser)
      })

      test('should have correct color on index page (on hover)', async ({ browser }) => {
        await openPage(browser, next, '/')
        await checkGreenButton(browser)
        await browser.locator('#link-other').hover()
        await expect(async () => {
          await checkGreenButton(browser)
        }).toPass({ timeout: 3_000 })
      })

      test('should have correct color on index page (on nav)', async ({ browser }) => {
        await openPage(browser, next, '/')
        await checkGreenButton(browser)
        await browser.locator('#link-other').click()

        await browser.locator('#link-index').waitFor()
        await checkPinkButton(browser)

        await browser.locator('#link-index').click()
        await checkGreenButton(browser)
      })
    })
  }
})
