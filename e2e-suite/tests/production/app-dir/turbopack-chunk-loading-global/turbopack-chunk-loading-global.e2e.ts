// Ported from test/production/app-dir/turbopack-chunk-loading-global/turbopack-chunk-loading-global.test.ts
import fs from 'node:fs'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

function collectJsFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir, { recursive: true, encoding: 'utf8' }).flatMap((entry) => {
    const full = path.join(dir, entry)
    return entry.endsWith('.js') && fs.statSync(full).isFile() ? [full] : []
  })
}

test.describe('turbopack-chunk-loading-global', () => {
  const next = createNextApp({
    source:
      'test/production/app-dir/turbopack-chunk-loading-global/turbopack-chunk-loading-global.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe(
    'chunk output',
    {
      skip:
        (process.env.NEXT_TEST_MODE === 'deploy' || !isTurbopack) &&
        'reads the output of a local Turbopack build',
    },
    () => {
      test('uses the custom global name and drops the default TURBOPACK global', async () => {
        const staticDir = path.join(next.testDir, '.next/static')
        const jsFiles = collectJsFiles(staticDir)
        expect(jsFiles.length).toBeGreaterThan(0)

        const allContent = jsFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n')

        // Custom global must be used for chunk loading (auto-prefixed with TURBOPACK_)
        expect(allContent.includes('globalThis.TURBOPACK_myApp')).toBe(true)

        // Bare default TURBOPACK global must not appear — if it does,
        // chunkLoadingGlobal was ignored by the Rust layer
        expect(/globalThis\.TURBOPACK(?!_)/.test(allContent)).toBe(false)
      })
    }
  )

  test.describe('runtime behavior', () => {
    test('renders content and handles interactions after hydration', async ({ browser }) => {
      await openPage(browser, next, '/')

      // Initial render
      const count = browser.locator('#count')
      await count.waitFor({ timeout: 5_000 })
      await expect(count).toHaveText('0')

      // Click increments — proves chunks loaded and JS executed correctly
      await browser.locator('button').first().click({ timeout: 5_000 })
      await expect(count).toHaveText('1')

      await browser.locator('button').first().click({ timeout: 5_000 })
      await expect(count).toHaveText('2')
    })
  })
})
