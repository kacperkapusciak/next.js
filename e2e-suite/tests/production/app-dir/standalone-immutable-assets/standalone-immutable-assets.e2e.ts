// Ported from test/production/app-dir/standalone-immutable-assets/standalone-immutable-assets.test.ts
import { join } from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

const { listClientChunks } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

// Immutable static files are only supported with Turbopack anyway
test.describe(
  'output: standalone with an adapter - immutable assets',
  { skip: !isTurbopack && 'Turbopack only' },
  () => {
    const next = createNextApp({
      source:
        'test/production/app-dir/standalone-immutable-assets/standalone-immutable-assets.test.ts',
      setup: { disableAutoSkewProtection: true },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('emits immutable assets and reports their hashes', async () => {
      const files = await listClientChunks(join(next.testDir, next.distDir))
      expect(files).toContain(expect.stringContaining('static/immutable/'))
      expect(files).not.toContain(expect.stringMatching(/^static\/chunks\//))

      // The standalone output is still written.
      expect(await next.call('hasFile', join(next.distDir, 'standalone', 'server.js'))).toBe(true)

      const hashes = await next.call<Record<string, string>>(
        'readJSON',
        join(next.distDir, 'immutable-static-hashes.json')
      )
      const staticFiles = await next.call<Array<{ id: string; immutableHash?: string }>>(
        'readJSON',
        'build-complete.json'
      )

      let immutableFileCount = 0
      for (const output of staticFiles) {
        const id = output.id.replace(/^[/\\]?_next[/\\]/, '').replaceAll('\\', '/')
        expect(output.immutableHash).toBe(hashes[id])
        if (output.immutableHash) {
          immutableFileCount++
        }
      }
      expect(immutableFileCount).toBeGreaterThan(0)
    })

    test('serves the page with immutable asset URLs and no deployment query', async ({
      browser,
    }) => {
      const html = await (await fetch(next.url + '/')).text()
      expect(html).toContain('/_next/static/immutable/')
      expect(html).not.toContain('?dpl=test-deployment-id')

      await openPage(browser, next, '/')
      await browser.locator('p').first().waitFor({ timeout: 5_000 })
      await expect(browser.locator('p').first()).toHaveText('hello world')
    })
  }
)
