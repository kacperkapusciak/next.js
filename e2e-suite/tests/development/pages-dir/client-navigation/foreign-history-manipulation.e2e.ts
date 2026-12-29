// Ported from test/development/pages-dir/client-navigation/foreign-history-manipulation.test.ts
import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

async function waitForNoRedbox(browser: Browser) {
  // `waitForNoRedbox` gives the redbox 5 s to appear.
  await setTimeout(5_000)
  expect(
    await browser
      .locator('nextjs-portal [aria-labelledby="nextjs__container_errors_label"]')
      .isVisible(),
    'no visible Redbox'
  ).toBe(false)
}

test.describe('Client navigation with foreign history manipulation', () => {
  const next = createNextApp({
    source: 'test/development/pages-dir/client-navigation/foreign-history-manipulation.test.ts',
    setup: {
      files: fileRef('fixture'),
      env: {
        TEST_STRICT_NEXT_HEAD: String(true),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should ignore history state without options', async ({ browser }) => {
    await openPage(browser, next, '/nav')
    // push history object without options
    await browser.evaluate(() => {
      window.history.pushState({ url: '/whatever' }, '', '/whatever')
      return null
    })
    await browser.locator('#about-link').click()
    await browser.locator('.nav-about').waitFor()
    await browser.back()
    await waitForNoRedbox(browser)
  })

  test('should ignore history state with an invalid url', async ({ browser }) => {
    await openPage(browser, next, '/nav')
    // push history object wit invalid url (not relative)
    await browser.evaluate(() => {
      window.history.pushState({ url: 'http://google.com' }, '', '/whatever')
      return null
    })
    await browser.locator('#about-link').click()
    await browser.locator('.nav-about').waitFor()
    await browser.back()
    await waitForNoRedbox(browser)
  })

  test('should ignore foreign history state with missing properties', async ({ browser }) => {
    await openPage(browser, next, '/nav')
    // push empty history state
    await browser.evaluate(() => {
      window.history.pushState({}, '', '/whatever')
      return null
    })
    await browser.locator('#about-link').click()
    await browser.locator('.nav-about').waitFor()
    await browser.back()
    await waitForNoRedbox(browser)
  })
})
