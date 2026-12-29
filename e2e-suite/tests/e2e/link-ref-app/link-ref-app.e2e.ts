// Ported from test/e2e/link-ref-app/link-ref-app.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { waitForIdleNetwork } from '../../../support/live-page.ts'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Link ref app', () => {
  const next = createNextApp({ source: 'test/e2e/link-ref-app/link-ref-app.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const noError = async (browser: Browser, pathname: string) => {
    await openPage(browser, next, '/')
    await browser.evaluate(`(function() {
      window.caughtErrors = []
      const origError = window.console.error
      window.console.error = function (format) {
        window.caughtErrors.push(format)
        origError(arguments)
      }
      window.next.router.replace('${pathname}')
    })()`)
    await expect(async () => {
      const errors = await browser.evaluate(`window.caughtErrors`)
      expect(errors).toEqual([])
    }).toPass({ timeout: 3_000 })
  }

  const didPrefetch = async (browser: Browser, pathname: string) => {
    const requests: string[] = []
    await openPage(browser, next, pathname, {
      beforePageLoad(page) {
        page.on('request', async (req) => {
          const url = new URL(req.url())
          const headers = await req.allHeaders()
          if (headers['next-router-prefetch']) {
            requests.push(url.pathname)
          }
        })
      },
    })

    await waitForIdleNetwork()

    await expect(async () => {
      expect(requests).toEqual(expect.arrayContaining([expect.stringContaining('/')]))
    }).toPass({ timeout: 3_000 })
  }

  test('should not have a race condition with a click handler', async ({ browser }) => {
    await openPage(browser, next, '/click-away-race-condition')
    await browser.locator('#click-me').click()
    await browser.locator('#the-menu').waitFor({ timeout: 10_000 })
  })

  if (isNextDev) {
    test('should not show error for function component with forwardRef', async ({ browser }) => {
      await noError(browser, '/function')
    })

    test('should not show error for class component as child of next/link', async ({ browser }) => {
      await noError(browser, '/class')
    })

    test('should handle child ref with React.createRef', async ({ browser }) => {
      await noError(browser, '/child-ref')
    })

    test('should handle child ref that is a function', async ({ browser }) => {
      await noError(browser, '/child-ref-func')
    })

    test('should handle child ref that is a function that returns a cleanup function', async ({
      browser,
    }) => {
      await noError(browser, '/child-ref-func-cleanup')
    })
  }

  if (!isNextDev) {
    test('should preload with forwardRef', async ({ browser }) => {
      await didPrefetch(browser, '/function')
    })

    test('should preload with child ref with React.createRef', async ({ browser }) => {
      await didPrefetch(browser, '/child-ref')
    })

    test('should preload with child ref with function', async ({ browser }) => {
      await didPrefetch(browser, '/child-ref-func')
    })

    test('should preload with child ref with function that returns a cleanup function', async ({
      browser,
    }) => {
      await didPrefetch(browser, '/child-ref-func-cleanup')
    })
  }
})
