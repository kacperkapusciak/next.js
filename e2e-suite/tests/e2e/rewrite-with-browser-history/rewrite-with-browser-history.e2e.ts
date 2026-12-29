// Ported from test/e2e/rewrite-with-browser-history/rewrite-with-browser-history.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('rewrites persist with browser history actions', () => {
  const next = createNextApp({
    source: 'test/e2e/rewrite-with-browser-history/rewrite-with-browser-history.test.ts',
    setup: {
      dependencies: {
        react: '19.3.0-canary-fef12a01-20260413',
        'react-dom': '19.3.0-canary-fef12a01-20260413',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('back-button should go back to rewritten path successfully', async ({ browser }) => {
    await openPage(browser, next, '/rewrite-me/path')

    await expect(browser.locator('#another')).toHaveText('another page')

    await browser.evaluate('window.beforeNav = 1')

    await browser.locator('#to-index').click()
    await browser.locator('#index').waitFor({ timeout: 10_000 })

    await browser.back()
    await expect(browser.locator('#another')).toHaveText('another page', { timeout: 10_000 })

    expect(await browser.evaluate('window.beforeNav ?? null')).toBe(1)
  })
})
