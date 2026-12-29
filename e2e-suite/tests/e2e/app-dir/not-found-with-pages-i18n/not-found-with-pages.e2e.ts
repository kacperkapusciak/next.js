// Ported from test/e2e/app-dir/not-found-with-pages-i18n/not-found-with-pages.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'
const isNextStart = process.env.NEXT_TEST_MODE === 'start'

const isAdapterTest = process.env.NEXT_ENABLE_ADAPTER === '1'

test.describe('not-found-with-pages-i18n', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/not-found-with-pages-i18n/not-found-with-pages.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextStart) {
    test('should write all locales to the pages manifest', async () => {
      const pagesManifest = JSON.parse(
        await next.call<string>('readFile', '.next/server/pages-manifest.json')
      )

      expect(pagesManifest['/404']).toBe('pages/404.html')
      expect(pagesManifest['/en/404']).toBe('pages/404.html')
      expect(pagesManifest['/en-GB/404']).toBe('pages/404.html')
    })
  }

  // When using the builder, pages router is incorrectly preferred. This is already fixed when using the adapter
  const SKIP_TEST_FOR_BUILDER = isNextDeploy ? !isAdapterTest : false

  if (!SKIP_TEST_FOR_BUILDER) {
    test.each(['/app-dir/foo', '/foo'])(
      'should prefer the app router 404 over the pages router 404 when both are present - browser %s',
      async (s, { browser }) => {
        await openPage(browser, next, s)
        await expect(browser.locator('h1').first()).toHaveText('APP ROUTER - 404 PAGE')

        await openPage(browser, next, '', { waitHydration: false })
        await expect(browser.locator('h1').first()).toHaveText('APP ROUTER - 404 PAGE')
      }
    )
  }

  test.each(SKIP_TEST_FOR_BUILDER ? ['/app-dir/foo'] : ['/app-dir/foo', '/foo'])(
    'should prefer the app router 404 over the pages router 404 when both are present - SSR %s',
    async (s) => {
      const ssr = await fetch(next.url + s)
      expect(ssr.status).toEqual(404)
      expect(await ssr.text()).toContain('APP ROUTER - 404 PAGE')
    }
  )
})
