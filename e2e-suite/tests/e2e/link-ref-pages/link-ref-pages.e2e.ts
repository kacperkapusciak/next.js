// Ported from test/e2e/link-ref-pages/link-ref-pages.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'

const { getClientBuildManifestLoaderChunkUrlPath } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

test.describe('Link ref forwarding', () => {
  const next = createNextApp({ source: 'test/e2e/link-ref-pages/link-ref-pages.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function noError(browser: Browser, pathname: string) {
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

  async function didPrefetch(browser: Browser, pathname: string) {
    await openPage(browser, next, pathname)
    const chunk = getClientBuildManifestLoaderChunkUrlPath(next.testDir, '/')

    await expect(async () => {
      const hrefs = await browser.evaluate(() =>
        [...document.querySelectorAll('link[rel=prefetch]')].map(
          (link) => link.getAttribute('href') || ''
        )
      )
      // Same as integration: prefetch hrefs must include the client build manifest loader chunk for `/`.
      expect(hrefs).toEqual(expect.arrayContaining([expect.stringContaining(chunk)]))
    }).toPass({ timeout: 3_000 })
  }

  test('should not have a race condition with a click handler', async ({ browser }) => {
    await openPage(browser, next, '/click-away-race-condition')
    await browser.locator('#click-me').click()
    await browser.locator('#the-menu').waitFor({ timeout: 10_000 })
  })

  test.describe('ref forwarding', () => {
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
  })

  // Prefetching is disabled in dev, and these checks read the local build manifest.
  test.describe('production mode', { skip: forceGate('start') }, () => {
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
  })
})
