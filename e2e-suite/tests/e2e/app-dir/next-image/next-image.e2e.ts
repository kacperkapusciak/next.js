// Ported from test/e2e/app-dir/next-image/next-image.test.ts
// Sandbox: fresh
import fs from 'node:fs/promises'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

async function render$(next: NextApp, path: string) {
  return cheerio.load(await (await fetch(next.url + path)).text())
}

test.describe('app dir - next-image', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/next-image/next-image.test.ts' })
  let assetQuery: string
  test.beforeAll(async () => {
    await next.start()
    assetQuery = await next.call<string>('getAssetQuery', true)
  })
  test.afterAll(() => next.stop())

  test.describe('ssr content', () => {
    if (!isNextDeploy) {
      test('should handle HEAD requests for uncached images', async () => {
        const imagesDir = path.join(next.testDir, '.next/cache/images')
        await fs.rm(imagesDir, { recursive: true, force: true }).catch(() => {})

        const $ = await render$(next, '/')
        const imageUrl = $('#app-layout').attr('src')

        const headRes = await fetch(next.url + imageUrl, { method: 'HEAD' })
        expect(headRes.status).toBe(200)
        expect(headRes.headers.get('content-type')).toMatch(/^image\//)
        expect(headRes.headers.get('X-Nextjs-Cache')).toBe('MISS')

        const contentLength = headRes.headers.get('content-length')
        expect(Number(contentLength || '0')).toBeGreaterThan(0)
        const headBody = await headRes.arrayBuffer()
        expect(headBody.byteLength).toBe(0)

        const getRes = await fetch(next.url + imageUrl)
        expect(getRes.status).toBe(200)
        expect(getRes.headers.get('content-type')).toMatch(/^image\//)
        expect(getRes.headers.get('X-Nextjs-Cache')).toBe('HIT')

        const getContentLength = getRes.headers.get('content-length')
        expect(Number(getContentLength || '0')).toBeGreaterThan(0)

        const getBody = await getRes.arrayBuffer()
        expect(getBody.byteLength).toBeGreaterThan(0)
        expect(getBody.byteLength).toBe(Number(getContentLength))
      })
    }

    test('should render images on / route', async () => {
      const $ = await render$(next, '/')

      const layout = $('#app-layout')
      expect(normalizeURL(layout.attr('src'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=85${assetQuery}`
      )
      expect(normalizeURL(layout.attr('srcset'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=640&q=85${assetQuery} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=85${assetQuery} 2x`
      )

      const page = $('#app-page')
      expect(normalizeURL(page.attr('src'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=90${assetQuery}`
      )
      expect(normalizeURL(page.attr('srcset'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=640&q=90${assetQuery} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=90${assetQuery} 2x`
      )

      const comp = $('#app-comp')
      expect(normalizeURL(comp.attr('src'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=80${assetQuery}`
      )
      expect(normalizeURL(comp.attr('srcset'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=640&q=80${assetQuery} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=80${assetQuery} 2x`
      )
    })

    test('should render images on /client route', async () => {
      const $ = await render$(next, '/client')

      const root = $('#app-layout')
      expect(normalizeURL(root.attr('src'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=85${assetQuery}`
      )
      expect(normalizeURL(root.attr('srcset'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=640&q=85${assetQuery} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=85${assetQuery} 2x`
      )

      const layout = $('#app-client-layout')
      expect(normalizeURL(layout.attr('src'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=55${assetQuery}`
      )
      expect(normalizeURL(layout.attr('srcset'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=640&q=55${assetQuery} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=55${assetQuery} 2x`
      )

      const page = $('#app-client-page')
      expect(normalizeURL(page.attr('src'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=60${assetQuery}`
      )
      expect(normalizeURL(page.attr('srcset'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=640&q=60${assetQuery} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=60${assetQuery} 2x`
      )

      const comp = $('#app-client-comp')
      expect(normalizeURL(comp.attr('src'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=50${assetQuery}`
      )
      expect(normalizeURL(comp.attr('srcset'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=640&q=50${assetQuery} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=50${assetQuery} 2x`
      )
    })

    test('should render images nested under page dir on /nested route', async () => {
      const $ = await render$(next, '/nested')

      const root = $('#app-layout')
      expect(normalizeURL(root.attr('src'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=85${assetQuery}`
      )
      expect(normalizeURL(root.attr('srcset'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=640&q=85${assetQuery} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=85${assetQuery} 2x`
      )

      const layout = $('#app-nested-layout')
      expect(normalizeURL(layout.attr('src'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=70${assetQuery}`
      )
      expect(normalizeURL(layout.attr('srcset'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=640&q=70${assetQuery} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=70${assetQuery} 2x`
      )

      const page = $('#app-nested-page')
      expect(normalizeURL(page.attr('src'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=75${assetQuery}`
      )
      expect(normalizeURL(page.attr('srcset'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=640&q=75${assetQuery} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=75${assetQuery} 2x`
      )

      const comp = $('#app-nested-comp')
      expect(normalizeURL(comp.attr('src'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=65${assetQuery}`
      )
      expect(normalizeURL(comp.attr('srcset'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=640&q=65${assetQuery} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=65${assetQuery} 2x`
      )
    })
  })

  test.describe('browser content', () => {
    test('should render images on / route', async ({ browser }) => {
      await openPage(browser, next, '/')

      const layout = browser.locator('#app-layout')
      await layout.waitFor({ timeout: 5_000 })
      expect(normalizeURL(await layout.getAttribute('src'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=85${assetQuery}`
      )
      expect(normalizeURL(await layout.getAttribute('srcset'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=640&q=85${assetQuery} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=85${assetQuery} 2x`
      )

      const page = browser.locator('#app-page')
      await page.waitFor({ timeout: 5_000 })
      expect(normalizeURL(await page.getAttribute('src'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=90${assetQuery}`
      )
      expect(normalizeURL(await page.getAttribute('srcset'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=640&q=90${assetQuery} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=90${assetQuery} 2x`
      )

      const comp = browser.locator('#app-comp')
      await comp.waitFor({ timeout: 5_000 })
      expect(normalizeURL(await comp.getAttribute('src'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=80${assetQuery}`
      )
      expect(normalizeURL(await comp.getAttribute('srcset'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=640&q=80${assetQuery} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=80${assetQuery} 2x`
      )
    })

    test('should render images nested under page dir on /nested route', async ({ browser }) => {
      await openPage(browser, next, '/nested')

      const root = browser.locator('#app-layout')
      await root.waitFor({ timeout: 5_000 })
      expect(normalizeURL(await root.getAttribute('src'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=85${assetQuery}`
      )
      expect(normalizeURL(await root.getAttribute('srcset'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=640&q=85${assetQuery} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.png&w=828&q=85${assetQuery} 2x`
      )

      const layout = browser.locator('#app-nested-layout')
      await layout.waitFor({ timeout: 5_000 })
      expect(normalizeURL(await layout.getAttribute('src'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=70${assetQuery}`
      )
      expect(normalizeURL(await layout.getAttribute('srcset'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=640&q=70${assetQuery} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=70${assetQuery} 2x`
      )

      const page = browser.locator('#app-nested-page')
      await page.waitFor({ timeout: 5_000 })
      expect(normalizeURL(await page.getAttribute('src'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=75${assetQuery}`
      )
      expect(normalizeURL(await page.getAttribute('srcset'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=640&q=75${assetQuery} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=75${assetQuery} 2x`
      )

      const comp = browser.locator('#app-nested-comp')
      await comp.waitFor({ timeout: 5_000 })
      expect(normalizeURL(await comp.getAttribute('src'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=65${assetQuery}`
      )
      expect(normalizeURL(await comp.getAttribute('srcset'))).toBe(
        `/_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=640&q=65${assetQuery} 1x, /_next/image?url=%2F_next%2Fstatic%2Fmedia%2Ftest.HASH.jpg&w=828&q=65${assetQuery} 2x`
      )
    })
  })

  test.describe('image content', () => {
    test('should render images on / route', async () => {
      const $ = await render$(next, '/')

      const res1 = await fetch(next.url + $('#app-layout').attr('src'))
      expect(res1.status).toBe(200)
      expect(res1.headers.get('content-type')).toBe('image/png')

      const res2 = await fetch(next.url + $('#app-page').attr('src'))
      expect(res2.status).toBe(200)
      expect(res2.headers.get('content-type')).toBe('image/png')

      const res3 = await fetch(next.url + $('#app-comp').attr('src'))
      expect(res3.status).toBe(200)
      expect(res3.headers.get('content-type')).toBe('image/png')
    })

    test('should render images on /client route', async () => {
      const $ = await render$(next, '/client')

      const res1 = await fetch(next.url + $('#app-layout').attr('src'))
      expect(res1.status).toBe(200)
      expect(res1.headers.get('content-type')).toBe('image/png')

      const res2 = await fetch(next.url + $('#app-client-layout').attr('src'))
      expect(res2.status).toBe(200)
      expect(res2.headers.get('content-type')).toBe('image/png')

      const res3 = await fetch(next.url + $('#app-client-page').attr('src'))
      expect(res3.status).toBe(200)
      expect(res3.headers.get('content-type')).toBe('image/png')

      const res4 = await fetch(next.url + $('#app-client-comp').attr('src'))
      expect(res4.status).toBe(200)
      expect(res4.headers.get('content-type')).toBe('image/png')
    })

    test('should render images nested under page dir on /nested route', async () => {
      const $ = await render$(next, '/nested')

      const res1 = await fetch(next.url + $('#app-layout').attr('src'))
      expect(res1.status).toBe(200)
      expect(res1.headers.get('content-type')).toBe('image/png')

      const res2 = await fetch(next.url + $('#app-nested-layout').attr('src'))
      expect(res2.status).toBe(200)
      expect(res2.headers.get('content-type')).toBe('image/jpeg')

      const res3 = await fetch(next.url + $('#app-nested-page').attr('src'))
      expect(res3.status).toBe(200)
      expect(res3.headers.get('content-type')).toBe('image/jpeg')

      const res4 = await fetch(next.url + $('#app-nested-comp').attr('src'))
      expect(res4.status).toBe(200)
      expect(res4.headers.get('content-type')).toBe('image/jpeg')
    })

    test('should render legacy images under /legacy route', async () => {
      const $ = await render$(next, '/legacy')

      const res2 = await fetch(next.url + $('#app-legacy-layout').attr('src'))
      expect(res2.status).toBe(200)
      expect(res2.headers.get('content-type')).toBe('image/png')

      const res3 = await fetch(next.url + $('#app-legacy-page').attr('src'))
      expect(res3.status).toBe(200)
      expect(res3.headers.get('content-type')).toBe('image/png')
    })

    test('should render legacy images in edge runtime on /legacy-edge-runtime route', async () => {
      const $ = await render$(next, '/legacy-edge-runtime')

      const res2 = await fetch(next.url + $('#app-legacy-edge-layout').attr('src'))
      expect(res2.status).toBe(200)
      expect(res2.headers.get('content-type')).toBe('image/png')

      const res3 = await fetch(next.url + $('#app-legacy-edge-page').attr('src'))
      expect(res3.status).toBe(200)
      expect(res3.headers.get('content-type')).toBe('image/png')
    })
  })
})

function normalizeURL(text: string | null | undefined) {
  return text!
    .replace(/test\.[0-9a-z_-]{4,}\.(png|jpe?g)/g, 'test.HASH.$1')
    .replace(/_next%2Fstatic%2Fimmutable%2F/g, '_next%2Fstatic%2F')
}
