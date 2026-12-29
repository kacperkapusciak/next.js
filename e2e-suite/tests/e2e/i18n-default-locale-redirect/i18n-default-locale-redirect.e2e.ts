// Ported from test/e2e/i18n-default-locale-redirect/i18n-default-locale-redirect.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { livePage } from '../../../support/live-page.ts'
import { openPage } from '../../../support/open.ts'

test.describe('i18-default-locale-redirect', () => {
  const next = createNextApp({
    source: 'test/e2e/i18n-default-locale-redirect/i18n-default-locale-redirect.test.ts',
    setup: {
      files: {
        pages: fileRef('app/pages'),
        'next.config.js': fileRef('app/next.config.js'),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not request a path prefixed with default locale', async ({ browser }) => {
    await openPage(browser, next, '/')
    let requestedDefaultLocalePath = false
    livePage().on('request', (request) => {
      if (new URL(request.url(), 'http://n').pathname === '/en/to-new') {
        requestedDefaultLocalePath = true
      }
    })

    await browser.locator('#to-new').click()
    await browser.locator('#new').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#new')).toHaveText('New')
    expect(requestedDefaultLocalePath).toBe(false)
  })

  test('should request a path prefixed with non-default locale', async ({ browser }) => {
    await openPage(browser, next, '/')
    let requestedNonDefaultLocalePath = false
    livePage().on('request', (request) => {
      if (new URL(request.url(), 'http://n').pathname === '/nl/to-new') {
        requestedNonDefaultLocalePath = true
      }
    })

    await browser.locator('#to-new-nl').click()
    await browser.locator('#new').waitFor({ timeout: 10_000 })
    await expect(browser.locator('#new')).toHaveText('New')
    expect(requestedNonDefaultLocalePath).toBe(true)
  })
})
