// Ported from test/development/pages-dir/client-navigation/link.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const waitForHydration = (browser: Browser) =>
  expect.poll(() => browser.evaluate('!!window.__NEXT_HYDRATED'), { timeout: 60_000 }).toBe(true)

test.describe('Client Navigation with <Link/>', () => {
  const next = createNextApp({
    source: 'test/development/pages-dir/client-navigation/link.test.ts',
    setup: {
      files: fileRef('fixture'),
      env: {
        TEST_STRICT_NEXT_HEAD: String(true),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should navigate the page', async ({ browser }) => {
    await openPage(browser, next, '/nav')
    await browser.locator('#about-link').click()
    await browser.locator('.nav-about').waitFor()
    await expect(browser.locator('p').first()).toHaveText('This is the about page.')
  })

  test('should navigate back after reload', async ({ browser }) => {
    await openPage(browser, next, '/nav')
    await browser.locator('#about-link').click()
    await browser.locator('.nav-about').waitFor()
    await browser.reload()
    await browser.locator('.nav-about').waitFor()
    await waitForHydration(browser)
    await browser.back()
    await expect(browser.locator('#about-link')).toHaveText(/About/)
  })

  test('should navigate forwards after reload', async ({ browser }) => {
    await openPage(browser, next, '/nav')
    await browser.locator('#about-link').click()
    await browser.locator('.nav-about').waitFor()
    await browser.back()
    await browser.locator('#about-link').waitFor()
    await browser.reload()
    await browser.locator('#about-link').waitFor()
    await waitForHydration(browser)
    await browser.forward()
    await expect(browser.locator('p').first()).toHaveText(/this is the about page/i, {
      timeout: 3_000,
    })
  })

  test('should navigate via the client side', async ({ browser }) => {
    await openPage(browser, next, '/nav')

    await browser.locator('#increase').click()
    await browser.locator('#about-link').click()
    await browser.locator('.nav-about').waitFor()
    await browser.locator('#home-link').click()
    await browser.locator('.nav-home').waitFor()
    await expect(browser.locator('#counter')).toHaveText('Counter: 1')
  })

  test('should navigate an absolute url', async ({ browser }) => {
    await openPage(browser, next, `/absolute-url?port=${new URL(next.url).port}`)
    await browser.locator('#absolute-link').click()
    await expect
      .poll(() => browser.evaluate(() => window.location.origin), { timeout: 30_000 })
      .toBe('https://vercel.com')
  })

  test('should call mouse handlers with an absolute url', async ({ browser }) => {
    await openPage(browser, next, `/absolute-url?port=${new URL(next.url).port}`)

    await browser.locator('#absolute-link-mouse-events').hover()

    await expect(browser.locator('#absolute-link-mouse-events')).toHaveAttribute(
      'data-hover',
      'true'
    )
  })

  test('should navigate an absolute local url', async ({ browser }) => {
    await openPage(browser, next, `/absolute-url?port=${new URL(next.url).port}`)
    await browser.evaluate('(window._didNotNavigate = true)')
    await browser.locator('#absolute-local-link').click()
    await browser.locator('.nav-about').waitFor()
    await expect(browser.locator('p').first()).toHaveText('This is the about page.')
    expect(await browser.evaluate('window._didNotNavigate')).toBe(true)
  })

  test('should navigate an absolute local url with as', async ({ browser }) => {
    await openPage(browser, next, `/absolute-url?port=${new URL(next.url).port}`)
    await browser.evaluate('(window._didNotNavigate = true)')
    await browser.locator('#absolute-local-dynamic-link').click()
    await expect(browser.locator('#dynamic-page')).toHaveText('hello', { timeout: 10_000 })
    expect(await browser.evaluate('window._didNotNavigate')).toBe(true)
  })
})
