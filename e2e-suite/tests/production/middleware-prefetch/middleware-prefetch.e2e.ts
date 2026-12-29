// Ported from test/production/middleware-prefetch/middleware-prefetch.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'

const { getClientBuildManifestLoaderChunkUrlPath } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

const scriptSources = (browser: Browser) =>
  browser.evaluate(() =>
    [...document.querySelectorAll('script')].map((script) => script.getAttribute('src'))
  )

test.describe('Middleware Production Prefetch', () => {
  const next = createNextApp({
    source: 'test/production/middleware-prefetch/middleware-prefetch.test.ts',
    setup: {
      env: {
        MIDDLEWARE_TEST: 'asdf',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('prefetch correctly for unexistent routes', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#made-up-link').hover()
    await expect(async () => {
      const attrs = await scriptSources(browser)
      const chunk = getClientBuildManifestLoaderChunkUrlPath(next.testDir, '/ssg-page')
      expect(attrs.some((src) => src && src.includes(chunk))).toBe(true)
    }).toPass({ timeout: 3_000 })
  })

  test('does not prefetch provided path if it will be rewritten', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#ssg-page-2').hover()
    await expect(async () => {
      const attrs = await scriptSources(browser)
      const chunk = getClientBuildManifestLoaderChunkUrlPath(next.testDir, '/ssg-page-2')
      expect(attrs.some((src) => src && src.includes(chunk))).toBe(false)
    }).toPass({ timeout: 3_000 })
  })
})
