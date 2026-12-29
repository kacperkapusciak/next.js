// Ported from test/e2e/swc-auto-polyfill/swc-auto-polyfill.test.ts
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

test.describe('swc-auto-polyfill', () => {
  const next = createNextApp({
    source: 'test/e2e/swc-auto-polyfill/swc-auto-polyfill.test.ts',
    setup: {
      dependencies: {
        'core-js': '3.38.1',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render the page correctly with swcEnvOptions enabled', async ({ browser }) => {
    await openPage(browser, next, '/')
    const result = browser.locator('#result')
    await result.waitFor({ timeout: 5_000 })
    await expect(result).toHaveText('a_b_c', { timeout: 3_000 })
  })

  if (!isNextDev && !isNextDeploy) {
    test('should include core-js polyfill in a chunk with user code', async () => {
      const jsFiles = (await listClientChunks(path.join(next.testDir, next.distDir))).filter((f) =>
        f.endsWith('.js')
      )

      // Find a chunk that contains BOTH the user code (a-b-c / a_b_c) AND
      // core-js polyfill artifacts. This proves SWC's usage-mode polyfill
      // injection is working: the user's page.tsx pulled in core-js modules
      // for String.prototype.replaceAll.
      let found = false
      for (const file of jsFiles) {
        const content = fs.readFileSync(path.join(next.testDir, next.distDir, file), 'utf-8')
        const hasUserCode = content.includes('a-b-c') || content.includes('a_b_c')
        const hasPolyfill =
          content.includes('replaceAll:function') || content.includes('replaceAll: function')

        if (hasUserCode && hasPolyfill) {
          found = true
          break
        }
      }

      expect(found).toBe(true)
    })
  }
})
