// Ported from test/production/bfcache-routing/index.test.ts
import type { Server } from 'node:http'
import { join } from 'node:path'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../support/live-page.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'

const { findPort, startStaticServer, stopApp } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

test.describe('bfcache-routing', () => {
  const next = createNextApp({
    source: 'test/production/bfcache-routing/index.test.ts',
    setup: { skipStart: true },
  })

  let baseUrl: string
  let app: Server

  test.beforeAll(async () => {
    await next.start()
    const { exitCode } = await next.call<{ exitCode: number }>('build')
    expect(exitCode).toBe(0)

    const exportDir = join(next.testDir, 'out')
    const port: number = await findPort()
    app = await startStaticServer(exportDir, undefined, port)
    baseUrl = `http://localhost:${port}`
  })

  test.afterAll(async () => {
    await stopApp(app)
    await next.stop()
  })

  // `waitForCondition()` waited 60 s, the old wrapper's default.
  const waitForOrigin = (browser: Browser, pattern: RegExp) =>
    expect
      .poll(() => browser.evaluate(() => window.location.origin), { timeout: 60_000 })
      .toMatch(pattern)
  const readHtml = (browser: Browser) => browser.evaluate(() => document.documentElement.innerHTML)

  test(
    'should not suspend indefinitely when page is restored from bfcache after an mpa navigation',
    {
      skip: Boolean(process.env.HEADLESS) && 'bfcache is only available in a headed browser',
    },
    async ({ browser }) => {
      // bfcache is not currently supported by CDP, so this test only runs in
      // headed mode (it is skipped when the HEADLESS env var is set)
      // https://bugs.chromium.org/p/chromium/issues/detail?id=1317959

      await openPage(browser, next, '/index.html', { baseUrl })

      // we overwrite the typical waitUntil: 'load' option here as the event is never being triggered if we hit the bfcache
      const bfOptions = { waitUntil: 'commit' as const }

      await browser.locator('a[href="https://example.vercel.sh"]').click({ timeout: 5_000 })
      await waitForOrigin(browser, /^https:\/\/example\.vercel\.sh$/)

      await livePage().goBack(bfOptions)

      await waitForOrigin(browser, /localhost/)

      expect(await readHtml(browser)).toContain('BFCache Test')

      await browser.evaluate(() => {
        document.querySelector('button')!.click()
        return null
      })

      expect(await readHtml(browser)).toContain('BFCache Test')

      await livePage().goForward(bfOptions)
      await livePage().goBack(bfOptions)

      await waitForOrigin(browser, /localhost/)

      expect(await readHtml(browser)).toContain('BFCache Test')

      await browser.evaluate(() => {
        document.querySelector<HTMLElement>('a[href="https://example.vercel.sh"]')!.click()
        return null
      })
      await waitForOrigin(browser, /^https:\/\/example\.vercel\.sh$/)
    }
  )

  test('should not repeat an MPA navigation when the page is restored from bfcache', async ({
    browser,
  }) => {
    let externalRequests = 0
    await openPage(browser, next, '/index.html', {
      baseUrl,
      async beforePageLoad(page) {
        // A 204 response cancels the navigation, so the page stays where it
        // is while the router is still waiting for the MPA navigation.
        await page.route('https://example.vercel.sh/**', (route) => {
          externalRequests++
          return route.fulfill({ status: 204 })
        })
      },
    })

    await browser.locator('#push-external').click({ timeout: 5_000 })
    await expect.poll(() => externalRequests, { timeout: 3_000 }).toBe(1)

    // Headless browsers don't use the bfcache, so simulate the event that's
    // fired when a page is restored from it.
    await browser.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
      return null
    })

    // A Transition anywhere in the app also renders the router's pending
    // updates. If the router still rendered the MPA navigation, it would
    // suspend and fire the navigation again.
    await browser.locator('#transition').click({ timeout: 5_000 })
    await browser.locator('#counter').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#counter')).toHaveText('1', { timeout: 3_000 })
    expect(externalRequests).toBe(1)

    // A new MPA navigation to the same URL still works after the restore.
    await browser.locator('#push-external').click({ timeout: 5_000 })
    await expect.poll(() => externalRequests, { timeout: 3_000 }).toBe(2)
  })
})
