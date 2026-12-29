// Ported from test/production/error-load-fail/error-load-fail.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'

const { getClientBuildManifestLoaderChunkUrlPath } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

test.describe('Failing to load _error', () => {
  const next = createNextApp({
    source: 'test/production/error-load-fail/error-load-fail.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('handles failing to load _error correctly', async ({ browser }) => {
    const chunk = getClientBuildManifestLoaderChunkUrlPath(next.testDir, '/_error')

    await openPage(browser, next, '/', {
      async beforePageLoad(page) {
        await page.route(`**/${chunk}*`, (route) => route.abort('blockedbyclient'))
      },
    })

    await browser.evaluate(`window.beforeNavigate = true`)
    await browser.locator('#to-broken').click()

    await expect
      .poll(() => browser.evaluate('window.beforeNavigate'), { timeout: 3_000 })
      .toBeFalsy()
  })
})
