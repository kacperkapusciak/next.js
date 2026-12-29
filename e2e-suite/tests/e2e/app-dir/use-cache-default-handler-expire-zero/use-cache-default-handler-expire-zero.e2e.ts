// Ported from test/e2e/app-dir/use-cache-default-handler-expire-zero/use-cache-default-handler-expire-zero.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextStart = !isNextDev && process.env.NEXT_TEST_MODE !== 'deploy'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe('use-cache-default-handler-expire-zero', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/use-cache-default-handler-expire-zero/use-cache-default-handler-expire-zero.test.ts',
    setup: {
      // Enable the built-in default cache handler's debug logging so we can
      // assert on its `set()` decisions in the CLI output. That output is not
      // available on deploy, so skip the deploy variant.
      env: { NEXT_PRIVATE_DEBUG_CACHE: '1' },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextStart) {
    test('does not save an expire:0 cache to the built-in default handler, but saves a short-lived one', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      expect(Date.parse((await browser.locator('#expire-zero-value').textContent())!)).not.toBe(NaN)
      expect(Date.parse((await browser.locator('#short-lived-value').textContent())!)).not.toBe(NaN)

      // Durable cache handler keys have an environment-state hash suffix.
      // The default handler skips storing the `expire: 0` entry (it would never
      // be served back in production)...
      expect(await next.get<string>('cliOutput')).toMatch(
        /DefaultCacheHandler: set \["([0-9a-f]{2})+",\[{"id":"expire-zero"}\],\["[A-Za-z0-9_-]+"(,"[^"]+")*\]\](?:[0-9a-f]{64})? skipped dynamic entry/
      )

      // ...and never reports it as stored.
      expect(await next.get<string>('cliOutput')).not.toMatch(
        /DefaultCacheHandler: set \["([0-9a-f]{2})+",\[{"id":"expire-zero"}\],\["[A-Za-z0-9_-]+"(,"[^"]+")*\]\](?:[0-9a-f]{64})? done/
      )

      // The short-lived (`expire: 60`) cache is still stored.
      expect(await next.get<string>('cliOutput')).toMatch(
        /DefaultCacheHandler: set \["([0-9a-f]{2})+",\[{"id":"short-lived"}\],\["[A-Za-z0-9_-]+"(,"[^"]+")*\]\](?:[0-9a-f]{64})? done/
      )
    })
  } else {
    test('saves an expire:0 cache to the built-in default handler in dev', async ({ browser }) => {
      await openPage(browser, next, '/')
      expect(Date.parse((await browser.locator('#expire-zero-value').textContent())!)).not.toBe(NaN)

      // In development the default handler keeps `expire: 0` entries (its
      // minimum retention serves them warm across reloads), so it stores rather
      // than skips. The implementation parts include the build ID and a
      // trailing HMR refresh hash.
      await expect(async () => {
        expect(await next.get<string>('cliOutput')).toMatch(
          /DefaultCacheHandler: set \["([0-9a-f]{2})+",\[{"id":"expire-zero"}\],\["[A-Za-z0-9_-]+"(,"[^"]+")+\]\] done/
        )
      }).toPass({ timeout: 3_000 })

      expect(await next.get<string>('cliOutput')).not.toMatch(
        /DefaultCacheHandler: set \["([0-9a-f]{2})+",\[{"id":"expire-zero"}\],\["[A-Za-z0-9_-]+"(,"[^"]+")+\]\] skipped/
      )
    })
  }
})
