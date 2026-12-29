// Ported from test/e2e/app-dir/asset-prefix-with-basepath/asset-prefix-with-basepath.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-dir assetPrefix with basePath handling', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/asset-prefix-with-basepath/asset-prefix-with-basepath.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  test('should redirect route when requesting it directly', async () => {
    const res = await fetch(next.url + '/custom-base-path/a/', { redirect: 'manual' })
    expect(res.status).toBe(308)
    expect(new URL(res.headers.get('location')!, next.url).pathname).toBe('/custom-base-path/a')
  })

  test('should render link', async () => {
    const $ = await render$('/custom-base-path')
    expect($('#to-a-trailing-slash').attr('href')).toBe('/custom-base-path/a')
  })

  test('should redirect route when requesting it directly by browser', async ({ browser }) => {
    await openPage(browser, next, '/custom-base-path/a')
    await expect(browser.locator('#a-page')).toHaveText('A page', { timeout: 10_000 })
  })

  test('should redirect route when clicking link', async ({ browser }) => {
    await openPage(browser, next, '/custom-base-path')
    await browser.locator('#to-a-trailing-slash').click()
    await expect(browser.locator('#a-page')).toHaveText('A page', { timeout: 10_000 })
  })

  test('bundles should return 200 on served assetPrefix', async () => {
    const $ = await render$('/custom-base-path')

    const bundles: string[] = []
    for (const script of $('script').toArray()) {
      const src = $(script).attr('src')
      if (src?.includes('/custom-asset-prefix/_next/static')) {
        bundles.push(src)
      }
    }

    expect(bundles.length).toBeGreaterThan(0)

    for (const src of bundles) {
      const { status } = await fetch(new URL(decodeURI(src), next.url))

      expect(status).toBe(200)
    }
  })

  test.describe('rewrites', () => {
    test('rewrites that do not start with assetPrefix should still work', async () => {
      const res = await fetch(next.url + '/custom-base-path/not-custom-asset-prefix/api/test-json')
      expect(res.status).toBe(200)
      expect(await res.text()).toBe('{"message":"test"}')
    })

    test('should respect rewrites that start with assetPrefix', async () => {
      const res = await fetch(next.url + '/custom-base-path/custom-asset-prefix/api/test-json')
      expect(res.status).toBe(200)
      expect(await res.text()).toBe('{"message":"test"}')
    })
  })
})
