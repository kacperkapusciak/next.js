// Ported from test/e2e/i18n-preferred-locale-detection/i18n-preferred-locale-detection.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { livePage } from '../../../support/live-page.ts'
import { openPage } from '../../../support/open.ts'

test.describe('i18-preferred-locale-redirect', () => {
  const next = createNextApp({
    source: 'test/e2e/i18n-preferred-locale-detection/i18n-preferred-locale-detection.test.ts',
    setup: {
      files: fileRef('app/'),
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should request a path prefixed with my preferred detected locale when accessing index', async ({
    browser,
  }) => {
    await openPage(browser, next, '/new', {
      locale: 'id',
    })

    let requestedPreferredLocalePathCount = 0
    livePage().on('request', (request) => {
      if (new URL(request.url(), 'http://n').pathname === '/id') {
        requestedPreferredLocalePathCount++
      }
    })

    // Throws on ERR_TOO_MANY_REDIRECTS.
    await browser.goto(next.url)

    await browser.locator('#index').waitFor({ timeout: 10_000 })

    await expect(browser.locator('#index')).toHaveText('Index')
    await expect(browser.locator('#current-locale')).toHaveText('id')

    expect(requestedPreferredLocalePathCount).toBe(1)
  })

  test('should not request a path prefixed with my preferred detected locale when clicking link to index from a non-locale-prefixed path', async ({
    browser,
  }) => {
    await openPage(browser, next, '/new', {
      locale: 'id',
    })

    await browser.locator('#to-index').waitFor({ timeout: 10_000 })
    await browser.locator('#to-index').click()
    await browser.locator('#index').waitFor({ timeout: 10_000 })

    await expect(browser.locator('#index')).toHaveText('Index')
    await expect(browser.locator('#current-locale')).toHaveText('en')
  })

  test('should request a path prefixed with my preferred detected locale when clicking link to index from a locale-prefixed path', async ({
    browser,
  }) => {
    await openPage(browser, next, '/id/new', {
      locale: 'id',
    })

    await browser.locator('#to-index').waitFor({ timeout: 10_000 })
    await browser.locator('#to-index').click()
    await browser.locator('#index').waitFor({ timeout: 10_000 })

    await expect(browser.locator('#index')).toHaveText('Index')
    await expect(browser.locator('#current-locale')).toHaveText('id')
  })
})
