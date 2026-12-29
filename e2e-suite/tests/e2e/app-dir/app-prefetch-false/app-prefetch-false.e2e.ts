// Ported from test/e2e/app-dir/app-prefetch-false/app-prefetch-false.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage, waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const getPathname = (url: string) => {
  const urlObj = new URL(url)
  return urlObj.pathname
}

const createRequestsListener = async (browser: Browser) => {
  // wait for network idle
  await waitForIdleNetwork()

  let requests: Array<[url: string, isPrefetch: boolean]> = []

  livePage().on('request', (req) => {
    requests.push([req.url(), !!req.headers()['next-router-prefetch']])
  })

  await browser.reload()

  return {
    getRequests: () => requests,
    clearRequests: () => {
      requests = []
    },
  }
}

test.describe('app-prefetch-false', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-prefetch-false/app-prefetch-false.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('should skip test in development mode', { skip: 'development mode' }, () => {})
  } else {
    test('should avoid double-fetching when optimistic navigation fails', async ({ browser }) => {
      await openPage(browser, next, '/foo')
      const { getRequests } = await createRequestsListener(browser)

      const foo = browser.locator('[href="/foo"]').first()
      await foo.waitFor({ timeout: 5_000 })
      await foo.click()
      const fooBar = browser.locator('[href="/foo/bar"]').first()
      await fooBar.waitFor({ timeout: 5_000 })
      await fooBar.click()
      console.log('getRequests()', getRequests())
      expect(getRequests().filter(([req]) => getPathname(req) === '/foo/bar').length).toBe(1)
    })
  }
})
