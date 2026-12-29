// Ported from test/production/chunk-load-failure/chunk-load-failure.test.ts
import fs from 'node:fs'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'

const { listClientChunks } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

const variants: Array<{ name: string; nextConfig: Record<string, unknown> }> = [
  { name: 'default', nextConfig: {} },
]
// Component chunks only exist in Turbopack production builds.
if (isTurbopack) {
  variants.push({
    name: 'generateComponentChunks',
    nextConfig: {
      experimental: {
        turbopackChunking: { generateComponentChunks: true },
      },
    },
  })
}

for (const { name, nextConfig } of variants) {
  test.describe(`chunk-load-failure (${name})`, () => {
    const next = createNextApp({
      source: 'test/production/chunk-load-failure/chunk-load-failure.test.ts',
      setup: { nextConfig },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    async function getNextDynamicChunk(content = 'this is a lazy loaded async component') {
      const distDir = path.join(next.testDir, next.distDir)
      const browserChunks = await listClientChunks(distDir)
      const nextDynamicChunks = browserChunks.filter(
        (f) => /\.js$/.test(f) && fs.readFileSync(path.join(distDir, f), 'utf8').includes(content)
      )
      expect(nextDynamicChunks).toHaveLength(1)

      return nextDynamicChunks[0]
    }

    test('should report async chunk load failures', async ({ browser }) => {
      const nextDynamicChunk = await getNextDynamicChunk()

      let chunkRequestCount = 0
      let pageError = undefined as Error | undefined
      await openPage(browser, next, '/dynamic', {
        async beforePageLoad(page) {
          await page.route(`**/${nextDynamicChunk}*`, async (route) => {
            chunkRequestCount++
            await route.abort('connectionreset')
          })
          page.on('pageerror', (error) => {
            pageError = error
          })
        },
      })

      await browser.locator('body').waitFor({ timeout: 5_000 })
      // Client errors show "This page couldn\u2019t load"
      await expect(browser.locator('body')).toContainText('This page couldn\u2019t load', {
        timeout: 3_000,
      })

      expect(pageError).toBeDefined()
      expect(pageError!.name).toBe('ChunkLoadError')
      if (isTurbopack) {
        // Turbopack retries a failed chunk load once before giving up: one initial
        // request plus one retry.
        expect(chunkRequestCount).toBe(2)
        const prefix = 'Failed to load chunk /_next/' + nextDynamicChunk
        expect(pageError!.message.slice(0, prefix.length)).toBe(prefix)
      } else {
        // Webpack does not retry yet, so the failure surfaces on the first request.
        expect(chunkRequestCount).toBe(1)
        expect(pageError!.message).toMatch(/^Loading chunk \S+ failed./)
        expect(pageError!.message).toContain('/_next/' + nextDynamicChunk)
      }
    })

    // Turbopack-only: webpack does not retry chunk loads yet, so a transient
    // failure there surfaces immediately as a ChunkLoadError.
    test(
      'should recover after a transient async chunk load failure',
      {
        skip: !isTurbopack && 'Turbopack only',
      },
      async ({ browser }) => {
        const nextDynamicChunk = await getNextDynamicChunk()

        let chunkRequestCount = 0
        let pageError = undefined as Error | undefined
        await openPage(browser, next, '/dynamic', {
          async beforePageLoad(page) {
            await page.route(`**/${nextDynamicChunk}*`, async (route) => {
              chunkRequestCount++
              // Fail only the first attempt; let the retry through.
              if (chunkRequestCount === 1) {
                await route.abort('connectionreset')
                return
              }
              await route.continue()
            })
            page.on('pageerror', (error) => {
              pageError = error
            })
          },
        })

        await browser.locator('body').waitFor({ timeout: 5_000 })
        await expect(browser.locator('body')).toContainText(
          'this is a lazy loaded async component',
          {
            timeout: 3_000,
          }
        )

        // One initial request that failed + one retry that succeeded.
        expect(chunkRequestCount).toBe(2)
        expect(pageError).toBeUndefined()
      }
    )

    test('should load the chunk when the same import() is called again after a failure', async ({
      browser,
    }) => {
      const nextDynamicChunk = await getNextDynamicChunk('this is a lazily imported module')

      let failRequests = true
      let failedRequestCount = 0
      let retryRequestCount = 0
      await openPage(browser, next, '/retry', {
        async beforePageLoad(page) {
          await page.route(`**/${nextDynamicChunk}*`, async (route) => {
            if (failRequests) {
              failedRequestCount++
              await route.abort('connectionreset')
              return
            }
            retryRequestCount++
            await route.continue()
          })
        },
      })

      const status = browser.locator('#status')
      await browser.locator('#load').click({ timeout: 5_000 })
      await status.waitFor({ timeout: 5_000 })
      await expect(status).toHaveText(/^ChunkLoadError/, { timeout: 3_000 })
      expect(failedRequestCount).toBeGreaterThan(0)

      // The network is back: calling the same import() again must request the
      // chunk again instead of reusing the failed load.
      failRequests = false
      await browser.locator('#load').click({ timeout: 5_000 })
      await status.waitFor({ timeout: 5_000 })
      await expect(status).toHaveText('this is a lazily imported module', { timeout: 3_000 })
      expect(retryRequestCount).toBe(1)
    })

    test('should report aborted chunks when navigating away', async ({ browser }) => {
      const nextDynamicChunk = await getNextDynamicChunk()

      let resolve = undefined as (() => void) | undefined
      try {
        await openPage(browser, next, '/dynamic', {
          recordLogs: true,
          async beforePageLoad(page) {
            await page.route(`**/${nextDynamicChunk}*`, async () => {
              // deterministically ensure that the async chunk is still loading during the navigation
              await new Promise<void>((r) => {
                resolve = r
              })
            })
            page.on('pageerror', (error) => {
              console.log('pageerror', error)
            })
          },
        })

        await browser.goto(next.url + '/other')

        await browser.locator('body').waitFor({ timeout: 5_000 })
        await expect(browser.locator('body')).toContainText('this is other')

        const logs = (await browserLogs(browser)).filter(
          (m) => m.source === 'warning' || m.source === 'error'
        )

        if (process.env.BROWSER_NAME === 'firefox') {
          expect(logs).toContain(
            expect.objectContaining({
              message: expect.stringContaining('Loading failed for the <script> with source'),
            })
          )
        } else {
          // Chrome and Safari doesn't show any errors or warnings here
          expect(logs).toEqual([])
        }
      } finally {
        // prevent hanging
        resolve?.()
      }
    })
  })
}
