// Ported from test/e2e/pages-app-next-dynamic-preload/pages-app-next-dynamic-preload.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

// `_app` renders a `next/dynamic` component that shares a module with `/` (but not with `/other`).
// The component is loaded by `_app`'s own async loader on every page, so every page has to preload
// the same chunks, the ones that loader requests, regardless of what the page already loaded.
test.describe('pages-app-next-dynamic-preload', () => {
  const next = createNextApp({
    source: 'test/e2e/pages-app-next-dynamic-preload/pages-app-next-dynamic-preload.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const pages = ['/', '/other']

  // The `/_next/static` scripts and stylesheets (including preloads) in the SSR HTML, with their
  // query strings (e.g. the deployment id).
  async function getReferencedAssets(pathname: string) {
    const $ = cheerio.load(await (await fetch(next.url + pathname)).text())
    const urls = $('script[src], link[href]')
      .toArray()
      .map((el) => $(el).attr('src') ?? $(el).attr('href') ?? '')
      .filter((url) => /^\/_next\/static\/.+\.(?:js|css)(?:\?|$)/.test(url))
    return [...new Set(urls)]
  }

  test.each(pages)('serves every asset referenced in the HTML of %s', async (pathname) => {
    const assets = await getReferencedAssets(pathname)
    expect(assets.length).toBeGreaterThan(0)

    const failed: string[] = []
    for (const asset of assets) {
      const res = await fetch(next.url + asset)
      if (res.status !== 200) failed.push(`${res.status} ${asset}`)
    }
    expect(failed).toEqual([])
  })

  test.each(pages)(
    'renders the _app next/dynamic component on %s',
    async (pathname, { browser }) => {
      await openPage(browser, next, pathname)

      await expect(browser.locator('#lazy')).toHaveText(
        'app-shared:lazy,page-shared:lazy,lazy-only-marker:lazy',
        { timeout: 3_000 }
      )
      await expect(browser.locator('#app')).toHaveText('app-shared:app')
    }
  )

  test('preloads the same _app next/dynamic chunks on every page', async () => {
    const preloadedChunks: Record<string, string[]> = {}
    for (const pathname of pages) {
      const chunks: string[] = []
      for (const asset of await getReferencedAssets(pathname)) {
        if (!/\.js(?:\?|$)/.test(asset)) continue
        const res = await fetch(next.url + asset)
        expect({ asset, status: res.status }).toEqual({ asset, status: 200 })
        if ((await res.text()).includes('lazy-only-marker')) {
          chunks.push(asset.split('?')[0])
        }
      }
      preloadedChunks[pathname] = chunks.sort()
    }

    expect(preloadedChunks['/']).not.toEqual([])
    expect(preloadedChunks['/other']).toEqual(preloadedChunks['/'])
  })
})
