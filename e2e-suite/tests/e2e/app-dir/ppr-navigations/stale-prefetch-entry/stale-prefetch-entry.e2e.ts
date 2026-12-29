// Ported from test/e2e/app-dir/ppr-navigations/stale-prefetch-entry/stale-prefetch-entry.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { loadRepoHelper } from '../../../../../support/overlay.ts'

const { findPort } = await loadRepoHelper<
  typeof import('../../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')
const { createTestDataServer } = await loadRepoHelper<
  typeof import('../../../../../../test/lib/test-data-service/writer.ts')
>('test/lib/test-data-service/writer.ts')
const { createTestLog } =
  await loadRepoHelper<typeof import('../../../../../../test/lib/test-log.ts')>(
    'test/lib/test-log.ts'
  )

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('stale-prefetch-entry', () => {
  // Deploy mode exclusion: This suite depends on a test-data service running on a local port.
  if (isNextDev || isNextDeploy) {
    // this is skipped in dev because PPR is not enabled in dev
    // and in deploy we can't rely on this test data service existing
    test('should skip dev & deploy', () => {})
    return
  }

  // The source sets `next.env` just before it starts the app. The env crosses to
  // the host with the setup options, so the port is picked before setup.
  const env: Record<string, string> = {}
  const next = createNextApp({
    source: 'test/e2e/app-dir/ppr-navigations/stale-prefetch-entry/stale-prefetch-entry.test.ts',
    setup: { skipStart: true, env },
  })
  let port: number
  test.beforeAll(async () => {
    port = await findPort()
    env.TEST_DATA_SERVICE_URL = `http://localhost:${port}`
    await next.start()
  })
  test.afterAll(() => next.stop())

  let server: ReturnType<typeof createTestDataServer> | undefined
  test.afterEach(() => {
    server?.close()
  })

  // This is a regression test where a condition that checked whether a cached
  // route entry was stale accidentally caused the router to treat prefetched
  // data as if it were complete data that didn't contain dynamic holes. This
  // prevented the dynamic data from ever streaming in.
  test('works if a prefetched route entry has become stale (too much time has elapsed since it was prefetched)', async ({
    browser,
  }) => {
    const TestLog = createTestLog()
    let autoresolveRequests = true
    const pendingRequests = new Map()
    server = createTestDataServer(async (key, res) => {
      TestLog.log('REQUEST: ' + key)
      if (autoresolveRequests) {
        res.resolve()
        return
      }
      if (pendingRequests.has(key)) {
        throw new Error('Request already pending for ' + key)
      }
      pendingRequests.set(key, res)
    })
    server.listen(port)
    await next.call('start')
    TestLog.assert(['REQUEST: Some data [static]'])
    autoresolveRequests = false

    await openPage(browser, next, '/', {
      // Override Date.now so we can simulate time passing to expire a
      // prefetch entry.
      async beforePageLoad(page) {
        await page.addInitScript(`
            __FAKE_NOW__ = 0
            Date = class extends Date {
              constructor(...args) {
                if (args.length === 0) {
                  super(__FAKE_NOW__)
                } else {
                  super(...args)
                }
              }
              static now() {
                return __FAKE_NOW__
              }
            }
          `)
      },
    })

    const startTime = await browser.evaluate(() => Date.now())

    // Explicitly hover over the link to trigger a prefetch.
    const link = browser.locator('a[href="/some-page"]')
    await link.hover()

    // Increment time by 3 minutes. This is longer than the default expiration
    // interval for prefetch entries.
    await browser.evaluate(() => {
      ;(window as unknown as { __FAKE_NOW__: number }).__FAKE_NOW__ = 60 * 1000 * 3
      return null
    })
    const endTime = await browser.evaluate(() => Date.now())
    // Sanity check.
    expect(endTime - startTime).toBe(60 * 1000 * 3)

    // Navigate. The prefetch entry will be stale.
    await link.click()

    // The static UI appears immediately because it was prerendered at
    // build time.
    const staticContainer = browser.locator('#static').first()
    await staticContainer.waitFor({ timeout: 5_000 })
    await expect(staticContainer).toHaveText('Some data [static]')

    // The dynamic data is fetched on navigation. (In the regression case that
    // this test simulates, the dynamic data was never requested, and the page
    // got stuck in a loading state.)
    await TestLog.waitFor(['REQUEST: Some data [dynamic]'])
    pendingRequests.get('Some data [dynamic]').resolve()

    // Now the dynamic data appears.
    const dynamicContainer = browser.locator('#dynamic').first()
    await dynamicContainer.waitFor({ timeout: 5_000 })
    await expect(dynamicContainer).toHaveText('Some data [dynamic]')
  })
})
