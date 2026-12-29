// Ported from test/e2e/swc-auto-polyfill-disabled/swc-auto-polyfill-disabled.test.ts
import fs from 'node:fs'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

const { listClientChunks } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

test.describe('swc-auto-polyfill-disabled', () => {
  const next = createNextApp({
    source: 'test/e2e/swc-auto-polyfill-disabled/swc-auto-polyfill-disabled.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render the page correctly without swcEnvOptions', async ({ browser }) => {
    await openPage(browser, next, '/')
    const result = browser.locator('#result')
    await result.waitFor({ timeout: 5_000 })
    await expect(result).toHaveText('a_b_c', { timeout: 3_000 })
  })

  if (!isNextDev && !isNextDeploy) {
    test('should not include replaceAll polyfill in non-framework chunks', async () => {
      const jsFiles = (await listClientChunks(path.join(next.testDir, next.distDir))).filter((f) =>
        f.endsWith('.js')
      )

      for (const file of jsFiles) {
        const content = fs.readFileSync(path.join(next.testDir, next.distDir, file), 'utf-8')
        // Skip the built-in polyfill-nomodule chunk (contains core-js license URL)
        if (content.includes('core-js/blob/')) continue

        // Without swcEnvOptions, no replaceAll polyfill should be injected
        expect(content).not.toMatch(/replaceAll[:]\s*function/)
      }
    })
  }
})
