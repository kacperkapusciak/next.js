// Ported from test/e2e/filesystem-cache/evict-after-snapshot.test.ts
// Sandbox: fresh
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'

const { getPnpmRealpathWorkaround } = await loadRepoHelper<
  typeof import('../../../../test/lib/pnpm-realpath-workaround.ts')
>('test/lib/pnpm-realpath-workaround.ts')

// Eviction requires the dev server (HMR) and persistent caching (Turbopack).
// Skip entirely in prod/start mode.
test.describe(
  'evict-after-snapshot',
  { skip: forceGate('!deploy') || forceGate('dev') || forceGate('turbopack') },
  () => {
    const env = {
      ENABLE_CACHING: '1',
      TURBO_ENGINE_IGNORE_DIRTY: '1',
      TURBO_ENGINE_SNAPSHOT_IDLE_TIMEOUT_MILLIS: '1000',
      // Persist even tiny snapshots so the test doesn't depend on the
      // minimum-compilation-time threshold.
      TURBO_ENGINE_SNAPSHOT_MIN_ACTIVE_TIME_MILLIS: '0',
      ENABLE_EVICTION: '1',
    }

    const next = createNextApp({
      source: 'test/e2e/filesystem-cache/evict-after-snapshot.test.ts',
      setup: {
        overrideFiles: getPnpmRealpathWorkaround(),
        env,
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    async function waitForSnapshotAndEviction() {
      // The idle timeout is 1s, give extra time for snapshot + eviction to complete
      await setTimeout(5000)
    }

    test(
      'should serve correct content after eviction and HMR',
      { timeout: 90_000 },
      async ({ browser }) => {
        await openPage(browser, next, '/')
        await browser.locator('p').first().waitFor({ timeout: 5_000 })
        await expect(browser.locator('p').first()).toHaveText('hello world', { timeout: 3_000 })

        let currentContent = 'hello world'
        for (let cycle = 1; cycle <= 3; cycle++) {
          await waitForSnapshotAndEviction()

          const prevContent = currentContent
          const nextContent = `cycle ${cycle}`
          await next.patchFile('app/page.tsx', (content) =>
            content!.replace(prevContent, nextContent)
          )
          currentContent = nextContent

          const expected = currentContent
          await browser.locator('p').first().waitFor({ timeout: 5_000 })
          await expect(browser.locator('p').first()).toHaveText(expected, { timeout: 10_000 })
        }
      }
    )
    test(
      'should handle client component HMR after eviction',
      { timeout: 90_000 },
      async ({ browser }) => {
        await openPage(browser, next, '/client')
        await browser.locator('p').first().waitFor({ timeout: 5_000 })
        await expect(browser.locator('p').first()).toHaveText('hello world', { timeout: 3_000 })

        await waitForSnapshotAndEviction()

        await next.patchFile(
          'app/client/page.tsx',
          (content) => content!.replace('hello world', 'hello eviction'),
          async () => {
            await browser.locator('p').first().waitFor({ timeout: 5_000 })
            await expect(browser.locator('p').first()).toHaveText('hello eviction', {
              timeout: 10_000,
            })
          }
        )
      }
    )
  }
)
