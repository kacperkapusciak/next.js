// Ported from test/development/app-dir/cache-components-spurious-cache-invalidation/cache-components-spurious-cache-invalidation.test.ts
// Sandbox: fresh
import * as nodeFs from 'node:fs'
import * as nodePath from 'node:path'
import { setTimeout as waitFor } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { readCachedValue, waitForStableCachedValue } from './cache-values.util.ts'

// In dev, `"use cache"` entries must only be discarded when something they
// can depend on changes (their code, or env) — and, conversely, they must
// never survive into a different dev server run, where the code may have
// changed while the server was down.

test.describe('cache-components-spurious-cache-invalidation', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/cache-components-spurious-cache-invalidation/cache-components-spurious-cache-invalidation.test.ts',
    setup: { files: fileRef('fixtures/default') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Serving the added page requires the file watcher to have processed
  // everything up to and including this addition, plus a compile — so any
  // invalidation that an earlier change could have caused has landed by now,
  // and a negative ("the cached value didn't change") can be asserted right
  // after, instead of waiting out an arbitrary settling period.
  async function addPageAndWaitUntilServable(pathname: string) {
    await next.patchFile(
      `app${pathname}/page.tsx`,
      `export default function Page() { return <p>${pathname}</p> }`
    )
    await expect
      .poll(async () => (await fetch(next.url + pathname)).status, { timeout: 15_000 })
      .toBe(200)
  }

  // Turbopack-only: on webpack, adding a page recompiles the server bundle
  // (the compiled-in client router filter changes), which replaces the
  // serving module instances, so module state doesn't survive there.
  if (isTurbopack) {
    test('keeps module state when an unrelated page is added', async () => {
      async function readRenderCount() {
        const html = await (await fetch(next.url + '/')).text()
        const match = html.match(/id="render-count">(\d+)</)
        expect(match).not.toBeNull()
        return Number(match![1])
      }

      const first = await readRenderCount()
      const second = await readRenderCount()
      expect(second).toBeGreaterThan(first)

      try {
        await addPageAndWaitUntilServable('/unrelated')
        await waitFor(2000)
        // If the page add re-evaluated the module, the counter restarted
        // from zero.
        expect(await readRenderCount()).toBeGreaterThan(second)
        await waitFor(2000)
        expect(await readRenderCount()).toBeGreaterThan(second)
      } finally {
        if (nodeFs.existsSync(nodePath.join(next.testDir, 'app/unrelated'))) {
          await next.call('deleteFile', 'app/unrelated/page.tsx')
        }
      }
    })
  }

  test('discards use cache entries when an env file changes', async ({ browser }) => {
    await openPage(browser, next, '/')
    const stableValue = await waitForStableCachedValue(next, browser)

    // The page reads this var, so its output depends on the change.
    await next.patchFile('.env', 'NEXT_PUBLIC_CACHE_BUSTER=busted')

    try {
      await expect(async () => {
        await openPage(browser, next, '/', { waitHydration: false })
        const envValue = browser.locator('#env-value').first()
        await envValue.waitFor({ timeout: 5_000 })
        expect(await envValue.textContent()).toBe('busted')
        expect(await readCachedValue(browser)).not.toBe(stableValue)
      }).toPass({ timeout: 15_000 })
    } finally {
      await next.call('deleteFile', '.env')
    }
  })

  test('refetches server components when an env change does not affect compiled output', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await waitForStableCachedValue(next, browser)

    await openPage(browser, next, '/', { waitHydration: false })
    await expect(browser.locator('#runtime-env-value').first()).toHaveText('unset')

    // This var is only read at render time, so the rebuild after the env
    // change is a no-op.
    await next.patchFile('.env', 'RUNTIME_GREETING=hello')

    try {
      // Deliberately no reload here.
      await expect(browser.locator('#runtime-env-value').first()).toHaveText('hello', {
        timeout: 15_000,
      })
    } finally {
      await next.call('deleteFile', '.env')
    }
  })
})
