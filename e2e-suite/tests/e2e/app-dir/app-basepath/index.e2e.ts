// Ported from test/e2e/app-dir/app-basepath/index.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { livePage, waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'

type Request = Awaited<ReturnType<LivePage['waitForRequest']>>
type Response = Awaited<ReturnType<LivePage['waitForResponse']>>

test.describe('app dir - basepath', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-basepath/index.test.ts',
    setup: {
      dependencies: {
        sass: 'latest',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (pathname: string) => (await fetch(next.url + pathname)).text()

  test('should successfully hard navigate from pages -> app', async ({ browser }) => {
    await openPage(browser, next, '/base/pages-path')
    const link = browser.locator('#to-another').first()
    await link.waitFor({ timeout: 5_000 })
    await link.click()
    // Hard nav from pages -> app triggers on-demand compilation in dev; allow extra time
    await browser.locator('#page-2').first().waitFor({ timeout: 30_000 })
  })

  test('should support `basePath`', async () => {
    const html = await render('/base')
    expect(html).toContain('<h1>Test Page</h1>')
  })

  test('should support Link with basePath prefixed', async ({ browser }) => {
    await openPage(browser, next, '/base')
    const link = browser.locator('a[href="/base/another"]').first()
    await link.waitFor({ timeout: 5_000 })
    await link.click()
    const page2 = browser.locator('#page-2').first()
    await page2.waitFor({ timeout: 10_000 })
    await expect(page2).toHaveText('Page 2')
  })

  test('should prefix segment metadata og image with basePath and pathname', async () => {
    const $ = cheerio.load(await render('/base/metadata'))
    const ogImageHref = $('meta[property="og:image"]').attr('content')
    expect(ogImageHref).toContain('/base/metadata/opengraph-image.png')
  })

  test('should prefix manifest with basePath', async () => {
    const $ = cheerio.load(await render('/base/metadata'))
    const manifestHref = $('link[rel="manifest"]').attr('href')
    expect(manifestHref).toContain('/base/manifest.webmanifest')
  })

  test('should prefix redirect() with basePath', async ({ browser }) => {
    await openPage(browser, next, '/base/redirect')
    await expect(browser).toHaveURL(`${next.url}/base/another`, { timeout: 3_000 })
  })

  test('should render usePathname without the basePath', async () => {
    const pathnames = ['/use-pathname', '/use-pathname-another']
    const validatorPromises = pathnames.map(async (pathname) => {
      const $ = cheerio.load(await render('/base' + pathname))
      expect($('#pathname').data('pathname')).toBe(pathname)
    })
    await Promise.all(validatorPromises)
  })

  test('should handle redirect in dynamic in suspense boundary routes with basePath', async ({
    browser,
  }) => {
    await openPage(browser, next, '/base/dynamic/source')
    const id = browser.locator('p').first()
    await id.waitFor({ timeout: 5_000 })
    await expect(async () => {
      // Check content is loaded first to avoid flakiness
      expect(await id.textContent()).toBe('id:dest')
      expect(await browser.url()).toBe(`${next.url}/base/dynamic/dest`)
    }).toPass({ timeout: 3_000 })
  })

  for (const path of ['/base/refresh', '/base/refresh?foo=bar']) {
    test(`should only make a single RSC call to the current page (${path})`, async ({
      browser,
    }) => {
      const rscRequests: string[] = []
      await openPage(browser, next, path, {
        beforePageLoad(page) {
          page.on('request', (request) => {
            const headers = request.headers()
            if (
              headers['rsc'] === '1' &&
              // Prefetches also include `rsc`
              headers['next-router-prefetch'] !== '1'
            ) {
              rscRequests.push(request.url())
            }
          })
        },
      })

      const button = browser.locator('button').first()
      await button.waitFor({ timeout: 5_000 })
      await button.click()
      await waitForIdleNetwork()
      await expect
        .poll(() => rscRequests, { timeout: 3_000 })
        .toEqual([expect.stringContaining(`${next.url}${path}`)])
    })
  }

  for (const { redirectType, buttonId } of [
    { redirectType: 'relative', buttonId: 'redirect-relative' },
    { redirectType: 'absolute', buttonId: 'redirect-absolute-internal' },
  ]) {
    test(`should properly stream an internal server action redirect() with a ${redirectType} URL`, async ({
      browser,
    }) => {
      const initialPagePath = '/base/client'
      const destinationPagePath = '/base/another'

      const requests: Request[] = []
      const responses: Response[] = []

      await openPage(browser, next, initialPagePath)

      livePage().on('request', (req) => {
        const url = req.url()

        if (url.includes(initialPagePath) || url.includes(destinationPagePath)) {
          requests.push(req)
        }
      })

      livePage().on('response', (res) => {
        const url = res.url()

        if (url.includes(initialPagePath) || url.includes(destinationPagePath)) {
          responses.push(res)
        }
      })

      const button = browser.locator(`#${buttonId}`).first()
      await button.waitFor({ timeout: 5_000 })
      await button.click()
      await expect(browser).toHaveURL(/\/base\/another/, { timeout: 3_000 })

      const page2 = browser.locator('#page-2').first()
      await page2.waitFor({ timeout: 10_000 })
      await expect(page2).toHaveText('Page 2')

      // This verifies the redirect & server response happens in a single roundtrip,
      // if the redirect resource was static. In development, these responses are always
      // dynamically generated, so we only expect a single request for build/deploy.
      // TODO(client-segment-cache): re-enable when this optimization is added back
      if (!next.isNextDev && !process.env.__NEXT_CACHE_COMPONENTS) {
        expect(requests).toHaveLength(1)
        expect(responses).toHaveLength(1)
      }

      const request = requests[0]
      const response = responses[0]

      expect(request.url()).toEqual(`${next.url}${initialPagePath}`)
      expect(request.method()).toEqual('POST')
      expect(response.status()).toEqual(200)

      const headers = await response.allHeaders()
      expect(headers['x-action-redirect']).toBeDefined()
      expect(headers.location).toBeUndefined()
      expect(headers['content-type']).toContain('text/x-component')
    })
  }

  test('should redirect externally when encountering absolute URLs on the same host outside the basePath', async ({
    browser,
  }) => {
    const initialPagePath = '/base/client'
    const destinationPagePath = '/outsideBasePath'

    const requests: Request[] = []

    await openPage(browser, next, initialPagePath)

    livePage().on('request', (req) => {
      const url = req.url()

      if (!url.includes('_next')) {
        requests.push(req)
      }
    })

    const button = browser.locator('#redirect-absolute-external').first()
    await button.waitFor({ timeout: 5_000 })
    await button.click()

    // `/outsideBasePath` is proxied to a third-party host, so the URL only
    // commits once that host responds, which can take longer than a `retry()`
    // cycle in CI. Wait for the browser to issue the document request instead,
    // which only depends on Next.js.
    //
    // We expect to see two requests, first a POST invoking the server
    // action. And second a GET request resolving the redirect.
    await expect
      .poll(() => requests.map((req) => [req.method(), req.url()]), { timeout: 3_000 })
      .toEqual([
        ['POST', `${next.url}${initialPagePath}`],
        ['GET', `${next.url}${destinationPagePath}`],
      ])

    const [firstRequest, secondRequest] = requests

    const firstResponse = (await firstRequest.response())!
    expect(firstResponse.status()).toEqual(200)
    const headers = await firstResponse.allHeaders()
    expect(headers['x-action-redirect']).toBeDefined()
    expect(headers.location).toBeUndefined()

    // Since this is an external request to a resource outside of NextJS
    // we expect to see a separate request resolving the external URL.
    const secondResponse = (await secondRequest.response())!
    expect(secondResponse.status()).toEqual(200)
    await expect(browser).toHaveURL(`${next.url}${destinationPagePath}`, { timeout: 3_000 })
  })
})
