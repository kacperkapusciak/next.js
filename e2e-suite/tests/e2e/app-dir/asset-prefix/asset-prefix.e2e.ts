// Ported from test/e2e/app-dir/asset-prefix/asset-prefix.test.ts
import { AsyncResource } from 'node:async_hooks'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-dir assetPrefix handling', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/asset-prefix/asset-prefix.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should redirect route when requesting it directly', async () => {
    const res = await fetch(next.url + '/a/', {
      redirect: 'manual',
    })
    expect(res.status).toBe(308)
    expect(new URL(res.headers.get('location')!, next.url).pathname).toBe('/a')
  })

  test('should render link', async () => {
    const $ = cheerio.load(await (await fetch(next.url + '/')).text())
    expect($('#to-a-trailing-slash').attr('href')).toBe('/a')
  })

  test('should redirect route when requesting it directly by browser', async ({ browser }) => {
    await openPage(browser, next, '/a')
    await expect(browser.locator('#a-page')).toHaveText('A page', { timeout: 10_000 })
  })

  test('should redirect route when clicking link', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#to-a-trailing-slash').click({ timeout: 5_000 })
    await expect(browser.locator('#a-page')).toHaveText('A page', { timeout: 10_000 })
  })

  if (isNextDev) {
    test('should apply HMR updates', async ({ browser }) => {
      // The HMR WebSocket connects to a URL derived from the asset prefix.
      const webSocketUrls: string[] = []
      await openPage(browser, next, '/a', {
        beforePageLoad(page) {
          page.on('websocket', (ws) => webSocketUrls.push(ws.url()))
        },
      })
      await expect(browser.locator('#a-page')).toHaveText('A page', { timeout: 10_000 })
      await expect
        .poll(() => webSocketUrls, { timeout: 3_000 })
        .toEqual(
          expect.arrayContaining([expect.stringContaining('/custom-asset-prefix/_next/hmr?')])
        )

      await next.patchFile(
        'app/a/page.js',
        (content) => content!.replace('A page', 'A page (updated)'),
        // `patchFile` calls this from an IPC event, outside the test's async context.
        AsyncResource.bind(async () => {
          await expect(browser.locator('#a-page')).toHaveText('A page (updated)', {
            timeout: 3_000,
          })
        })
      )
    })
  }

  test('bundles should return 200 on served assetPrefix', async () => {
    const $ = cheerio.load(await (await fetch(next.url + '/')).text())

    const bundles: string[] = []
    for (const script of $('script').toArray()) {
      const src = $(script).attr('src')
      if (src?.includes('/custom-asset-prefix/_next/static')) {
        bundles.push(src)
      }
    }

    expect(bundles.length).toBeGreaterThan(0)

    for (const src of bundles) {
      const { status } = await fetch(next.url + decodeURI(src))

      expect(status).toBe(200)
    }
  })

  test.describe('rewrites', () => {
    test('rewrites that do not start with assetPrefix should still work', async () => {
      const res = await fetch(next.url + '/not-custom-asset-prefix/api/test-json', {})
      expect(res.status).toBe(200)
      expect(await res.text()).toBe('{"message":"test"}')
    })

    test('should respect rewrites that start with assetPrefix', async () => {
      const res = await fetch(next.url + '/custom-asset-prefix/api/test-json', {})
      expect(res.status).toBe(200)
      expect(await res.text()).toBe('{"message":"test"}')
    })
  })
})
