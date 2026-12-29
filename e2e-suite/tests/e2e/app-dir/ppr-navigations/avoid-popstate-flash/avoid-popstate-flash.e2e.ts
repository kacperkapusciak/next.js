// Ported from test/e2e/app-dir/ppr-navigations/avoid-popstate-flash/avoid-popstate-flash.test.ts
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

test.describe('avoid-popstate-flash', () => {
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
    source: 'test/e2e/app-dir/ppr-navigations/avoid-popstate-flash/avoid-popstate-flash.test.ts',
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

  test('does not flash back to partial PPR data during back/forward navigation', async ({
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
    TestLog.assert(['REQUEST: Static'])
    autoresolveRequests = false

    await openPage(browser, next, '/')

    // Navigate to the target page.
    await browser.locator('a[href="/some-page"]').click()

    // The static UI appears immediately because it was prerendered at
    // build time.
    const staticContainer = browser.locator('#static').first()
    await staticContainer.waitFor({ timeout: 5_000 })
    await expect(staticContainer).toHaveText('Static')

    await TestLog.waitFor(['REQUEST: Dynamic'])
    pendingRequests.get('Dynamic').resolve()

    // Now the dynamic data appears.
    const dynamic = browser.locator('#dynamic').first()
    await dynamic.waitFor({ timeout: 5_000 })
    await expect(dynamic).toHaveText('Dynamic')

    // At this point all the data has been loaded into the cache. We're going
    // to test what happens during a back/forward navigation.

    // Set a global state that causes Suspense fallbacks to throw.
    const checkbox = browser.locator('#should-fallback-throw')
    await checkbox.click()
    expect(await checkbox.isChecked()).toBe(true)

    // Navigate using back/forward using the browser's history stack. This
    // should not trigger a fresh navigation, nor any network requests. We
    // should read the data from the cache. And we should not render the
    // partially complete PPR data that was used during the initial navigation.
    //
    // If the data is not read from cache, or if partial data is shown, it will
    // trigger a fallback, which will throw an error because of the state we
    // set above.
    await browser.back()
    await browser.forward()

    // Confirm that the dynamic data is visible. This implies that the fallback
    // did not throw.
    await dynamic.waitFor({ timeout: 5_000 })
    await expect(dynamic).toHaveText('Dynamic')

    // There should have been no additional requests.
    TestLog.assert([])
  })
})
