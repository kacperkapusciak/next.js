// Ported from test/e2e/url/url.test.ts
import cheerio from 'cheerio'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, isNextDev, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { innerText } from '../../../support/page.ts'

// |         | Pages Client            | Pages Server (SSR,RSC)  | API Routes/Middleware/Metadata |
// |---------|-------------------------|-------------------------|--------------------------------|
// | new URL | /_next/static/media/... | /_next/static/media/... | /server/assets/...             |
// | import  | /_next/static/media/... | /_next/static/media/... | /_next/static/media/...        |
// |---------|-------------------------|-------------------------|--------------------------------|
//
// Webpack has
// - a bug where App Router API routes (and Metadata) return client assets for `new URL`s.
// - a bug where Edge Page routes return client assets for `new URL`s.
// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// No deploy-specific incompatibility is documented.
test.describe(`Handle new URL asset references`, { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/url/url.test.ts',
    setup: {
      // rely on skew protection when deployed
      env: isNextDev
        ? {}
        : { NEXT_DEPLOYMENT_ID: 'test-deployment-id', __NEXT_SUPPORTS_IMMUTABLE_ASSETS: '1' },
    },
  })

  const serverFileRegex = expect.stringMatching(
    /file:.*\/.next(\/dev)?\/server\/.*\/vercel.HASH.png$/
  )
  const serverEdgeUrl = isTurbopack
    ? `blob:server/edge/assets/vercel.HASH.png`
    : `blob:vercel.HASH.png`

  let clientUrl: string
  const expectedPageContent = (count: number) => 'Hello ' + Array(count).fill(clientUrl).join('+')

  test.beforeAll(async () => {
    await next.start()
    let expectedToken: string | undefined
    if (isNextDev || !isTurbopack) {
      expectedToken = undefined
    } else {
      expectedToken = await next.get<string | undefined>('assetToken')
    }
    clientUrl =
      isTurbopack && !isNextDev
        ? `/_next/static/immutable/media/vercel.HASH.png`
        : `/_next/static/media/vercel.HASH.png${expectedToken ? `?dpl=${expectedToken}` : ''}`
  })
  test.afterAll(() => next.stop())

  async function fetchJSON(path: string) {
    const response = await fetch(next.url + path)
    expect(response.ok).toBe(true)
    return JSON.parse(stripVercelPngHash(await response.text()))
  }

  async function expectRendered(path: string, count: number) {
    const $ = cheerio.load(await (await fetch(next.url + path)).text())
    expect(stripVercelPngHash($('main').text())).toEqual(expectedPageContent(count))
  }

  async function expectClientRendered(browser: Browser, path: string, count: number) {
    await openPage(browser, next, path)
    await browser.locator('main').first().waitFor({ timeout: 5_000 })
    await expect
      .poll(async () => stripVercelPngHash(await innerText(browser, 'main')), { timeout: 3_000 })
      .toEqual(expectedPageContent(count))
  }

  test('should respond on middleware api', async () => {
    expect(await fetchJSON('/middleware')).toEqual({
      imported: clientUrl,
      url: serverEdgeUrl,
    })
  })

  test.describe('app router', () => {
    test('should respond on webmanifest', async () => {
      expect(await fetchJSON('/manifest.webmanifest')).toEqual({
        short_name: 'Next.js',
        name: 'Next.js',
        icons: [
          {
            src: clientUrl,
            type: 'image/png',
            sizes: '512x512',
          },
        ],
        // TODO Webpack bug?
        description: isTurbopack ? serverFileRegex : clientUrl,
      })
    })

    test('should respond on opengraph-image', async () => {
      expect(await fetchJSON('/opengraph-image')).toEqual({
        imported: clientUrl,
        // TODO Webpack bug?
        url: isTurbopack ? serverFileRegex : clientUrl,
      })
    })

    for (const page of ['/rsc', '/rsc-edge', '/client', '/client-edge']) {
      const skip = !isTurbopack && page.includes('edge') && 'TODO Webpack bug?'

      test(`should render the ${page} page`, { skip }, async () => {
        await expectRendered(page, 2)
      })

      test(`should client-render the ${page} page`, { skip }, async ({ browser }) => {
        await expectClientRendered(browser, page, 2)
      })
    }

    test('should respond on API', async () => {
      expect(await fetchJSON('/api')).toEqual({
        imported: clientUrl,
        // TODO Webpack bug?
        url: isTurbopack ? serverFileRegex : clientUrl,
        size: isTurbopack ? 30079 : expect.any(String),
      })
    })
  })

  test.describe('pages router', () => {
    for (const [page, count] of [
      ['/pages/static', 2],
      ['/pages/ssr', 3],
      ['/pages/ssg', 3],
      ['/pages-edge/static', 2],
      ['/pages-edge/ssr', 3],
    ] as const) {
      const skip = !isTurbopack && page.includes('edge') && 'TODO Webpack bug?'

      test(`should render the ${page} page`, { skip }, async () => {
        await expectRendered(page, count)
      })

      test(`should client-render the ${page} page`, { skip }, async ({ browser }) => {
        await expectClientRendered(browser, page, count)
      })
    }

    test('should respond on API', async () => {
      expect(await fetchJSON('/api/pages/')).toEqual({
        imported: clientUrl,
        url: serverFileRegex,
        size: 30079,
      })
    })

    test('should respond on edge API', async () => {
      expect(await fetchJSON('/api/pages-edge/')).toEqual({
        imported: clientUrl,
        url: serverEdgeUrl,
      })
    })
  })
})

function stripVercelPngHash(text: string) {
  return text.replace(/vercel\.[0-9a-z_-]{4,}\.png/g, 'vercel.HASH.png')
}
