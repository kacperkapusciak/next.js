import { setTimeout } from 'node:timers/promises'
import { stripVTControlCharacters } from 'node:util'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import {
  createNextApp,
  fileRef,
  isNextDev,
  isTurbopack,
  type NextApp,
} from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

const { retry } = await loadRepoHelper<typeof import('../../../../../test/lib/next-test-utils.ts')>(
  'test/lib/next-test-utils.ts'
)

// Ports the source folder's `app-static-test-utils.ts`.

/** `next.render$()` */
export async function render$(next: NextApp, path: string, init?: RequestInit) {
  const response = await fetch(next.url + path, init)
  return cheerio.load(await response.text())
}

/** `elementByCss(selector).text()`: waits for a visible element, then reads it once. */
export async function textOf(browser: Browser, selector: string, timeout = 5_000) {
  const element = browser.locator(selector)
  await element.waitFor({ timeout })
  return (await element.textContent()) ?? ''
}

export function setupAppStatic(source: string, fixtureFiles?: string[]) {
  const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'
  const next = createNextApp({
    source,
    setup: {
      ...(fixtureFiles
        ? {
            files: Object.fromEntries(
              [
                '.env.development',
                'app/layout.js',
                'cache-handler.js',
                'next.config.js',
                ...fixtureFiles,
              ].map((file) => [file, fileRef(file)])
            ),
          }
        : {}),
      env: {
        NEXT_DEBUG_BUILD: '1',
        ...(process.env.CUSTOM_CACHE_HANDLER
          ? { CUSTOM_CACHE_HANDLER: process.env.CUSTOM_CACHE_HANDLER }
          : {}),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())
  return {
    next,
    isNextDev,
    isNextStart: !isNextDev && !isNextDeploy,
    isNextDeploy,
    isTurbopack,
    isRspack: Boolean(process.env.NEXT_RSPACK),
  }
}

type AppStaticContext = ReturnType<typeof setupAppStatic>

export function registerStreamingTests({ next, isNextDev }: AppStaticContext) {
  test.each([
    { path: '/stale-cache-serving/app-page' },
    { path: '/stale-cache-serving/route-handler' },
    { path: '/stale-cache-serving-edge/app-page' },
    { path: '/stale-cache-serving-edge/route-handler' },
  ])('should stream properly for $path', async ({ path }) => {
    // Prime the cache.
    let res = await fetch(next.url + path)
    expect(res.status).toBe(200)
    await res.text()

    for (let i = 0; i < 6; i++) {
      await setTimeout(1000)

      res = await fetch(next.url + path)
      // fetch resolves when the response headers arrive, which is the first
      // byte of the response.
      const startedStreaming = Date.now()

      let data: any
      if (res.headers.get('content-type')!.includes('application/json')) {
        data = await res.json()
      } else {
        const html = await res.text()
        const $ = cheerio.load(html)
        const dataJSON = $('#data').text()
        try {
          data = JSON.parse(dataJSON)
        } catch (cause) {
          throw new Error(`Failed to parse JSON from data-start attribute: "${dataJSON}"`, {
            cause,
          })
        }
      }
      const finishedAt = Date.now()

      const startedResponding = +data.start
      if (Number.isNaN(startedResponding)) {
        throw new Error(`Expected start to be a number. Received: "${data.start}"`)
      }

      // The response must not be blocked on the 3s background revalidation:
      // neither the first byte (TTFB) nor the terminating chunk (res.end).
      // Using the route-start time excludes cold-boot/infra latency.
      if (startedStreaming - startedResponding >= 3000) {
        throw new Error(
          `Response #${i} first byte took too long: ${startedStreaming - startedResponding}ms`
        )
      }
      if (finishedAt - startedResponding >= 3000) {
        throw new Error(
          `Response #${i} took too long to complete: ${finishedAt - startedResponding}ms`
        )
      }
    }
  })

  test('should correctly handle statusCode with notFound + ISR', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await fetch(next.url + '/articles/non-existent')

      if (process.env.__NEXT_CACHE_COMPONENTS && !isNextDev) {
        expect(res.status).toBe(200)
      } else {
        expect(res.status).toBe(404)
      }
      expect(await res.text()).toContain('This page could not be found')
      await setTimeout(500)
    }
  })
}

export function registerRoutingTests({
  next,
  isNextDev,
  isNextStart,
  isNextDeploy,
}: AppStaticContext) {
  // since we aren't leveraging fs cache with custom handler
  // then these will 404 as they are cache misses
  if (!(isNextStart && process.env.CUSTOM_CACHE_HANDLER)) {
    test('should handle dynamicParams: false correctly', async () => {
      const validParams = ['tim', 'seb', 'styfle']

      for (const param of validParams) {
        const res = await fetch(next.url + `/blog/${param}`, {
          redirect: 'manual',
        })
        expect(res.status).toBe(200)
        const html = await res.text()
        const $ = cheerio.load(html)

        expect(JSON.parse($('#params').text())).toEqual({
          author: param,
        })
        expect($('#page').text()).toBe('/blog/[author]')
      }
      const invalidParams = ['timm', 'non-existent']

      for (const param of invalidParams) {
        const invalidRes = await fetch(next.url + `/blog/${param}`, {
          redirect: 'manual',
        })
        expect(invalidRes.status).toBe(404)
        expect(await invalidRes.text()).toContain('page could not be found')
      }
    })
  }

  test('should work with forced dynamic path', async () => {
    for (const slug of ['first', 'second']) {
      const res = await fetch(next.url + `/dynamic-no-gen-params-ssr/${slug}`, {
        redirect: 'manual',
      })
      expect(res.status).toBe(200)
      expect(await res.text()).toContain(`${slug}`)
    }
  })

  test('should work with dynamic path no generateStaticParams', async () => {
    for (const slug of ['first', 'second']) {
      const res = await fetch(next.url + `/dynamic-no-gen-params/${slug}`, {
        redirect: 'manual',
      })
      expect(res.status).toBe(200)
      expect(await res.text()).toContain(`${slug}`)
    }
  })

  test('should handle dynamicParams: true correctly', async () => {
    const paramsToCheck = [
      {
        author: 'tim',
        slug: 'first-post',
      },
      {
        author: 'seb',
        slug: 'second-post',
      },
      {
        author: 'styfle',
        slug: 'first-post',
      },
      {
        author: 'new-author',
        slug: 'first-post',
      },
    ]

    for (const params of paramsToCheck) {
      const res = await fetch(next.url + `/blog/${params.author}/${params.slug}`, {
        redirect: 'manual',
      })
      expect(res.status).toBe(200)
      const html = await res.text()
      const $ = cheerio.load(html)

      expect(JSON.parse($('#params').text())).toEqual(params)
      expect($('#page').text()).toBe('/blog/[author]/[slug]')
    }
  })

  // since we aren't leveraging fs cache with custom handler
  // then these will 404 as they are cache misses
  if (!(isNextStart && process.env.CUSTOM_CACHE_HANDLER)) {
    test('should navigate to static path correctly', async ({ browser }) => {
      await openPage(browser, next, '/blog/tim')
      await browser.evaluate('window.beforeNav = 1')

      expect(await browser.evaluate('document.documentElement.innerHTML')).toContain(
        '/blog/[author]'
      )
      await browser.locator('#author-2').click({ timeout: 5_000 })

      await expect(async () => {
        const params = JSON.parse(await textOf(browser, '#params'))
        expect(params.author).toBe('seb')
      }).toPass({ timeout: 30_000, intervals: [1_000] })

      expect(await browser.evaluate('window.beforeNav')).toBe(1)
      await browser.locator('#author-1-post-1').click({ timeout: 5_000 })

      await expect(async () => {
        const params = JSON.parse(await textOf(browser, '#params'))
        expect(params.author).toBe('tim')
        expect(params.slug).toBe('first-post')
      }).toPass({ timeout: 30_000, intervals: [1_000] })

      expect(await browser.evaluate('window.beforeNav')).toBe(1)
      await browser.back()

      await expect(async () => {
        const params = JSON.parse(await textOf(browser, '#params'))
        expect(params.author).toBe('seb')
      }).toPass({ timeout: 30_000, intervals: [1_000] })

      expect(await browser.evaluate('window.beforeNav')).toBe(1)
    })
  }

  test('should ssr dynamically when detected automatically with fetch cache option', async () => {
    const pathname = '/ssr-auto/cache-no-store'
    const initialRes = await fetch(next.url + pathname, {
      redirect: 'manual',
    })
    expect(initialRes.status).toBe(200)

    const initialHtml = await initialRes.text()
    const initial$ = cheerio.load(initialHtml)

    expect(initial$('#page').text()).toBe(pathname)
    const initialDate = initial$('#date').text()

    expect(initialHtml).toContain('Example Domain')

    const secondRes = await fetch(next.url + pathname, {
      redirect: 'manual',
    })
    expect(secondRes.status).toBe(200)

    const secondHtml = await secondRes.text()
    const second$ = cheerio.load(secondHtml)

    expect(second$('#page').text()).toBe(pathname)
    const secondDate = second$('#date').text()

    expect(secondHtml).toContain('Example Domain')
    expect(secondDate).not.toBe(initialDate)
  })

  test('should render not found pages correctly and fallback to the default one', async () => {
    const res = await fetch(next.url + `/blog/shu/hi`, {
      redirect: 'manual',
    })

    const html = await res.text()
    expect(html).toContain('"noindex"')
    expect(html).toContain('This page could not be found.')

    if (process.env.__NEXT_CACHE_COMPONENTS && !isNextDev) {
      expect(res.status).toBe(200)
    } else {
      expect(res.status).toBe(404)
    }
  })

  // TODO-APP: support fetch revalidate case for dynamic rendering
  test.skip('should ssr dynamically when detected automatically with fetch revalidate option', async () => {
    const pathname = '/ssr-auto/fetch-revalidate-zero'
    const initialRes = await fetch(next.url + pathname, {
      redirect: 'manual',
    })
    expect(initialRes.status).toBe(200)

    const initialHtml = await initialRes.text()
    const initial$ = cheerio.load(initialHtml)

    expect(initial$('#page').text()).toBe(pathname)
    const initialDate = initial$('#date').text()

    expect(initialHtml).toContain('Example Domain')

    const secondRes = await fetch(next.url + pathname, {
      redirect: 'manual',
    })
    expect(secondRes.status).toBe(200)

    const secondHtml = await secondRes.text()
    const second$ = cheerio.load(secondHtml)

    expect(second$('#page').text()).toBe(pathname)
    const secondDate = second$('#date').text()

    expect(secondHtml).toContain('Example Domain')
    expect(secondDate).not.toBe(initialDate)
  })

  test('should ssr dynamically when forced via config', async () => {
    const initialRes = await fetch(next.url + '/ssr-forced', {
      redirect: 'manual',
    })
    expect(initialRes.status).toBe(200)

    const initialHtml = await initialRes.text()
    const initial$ = cheerio.load(initialHtml)

    expect(initial$('#page').text()).toBe('/ssr-forced')
    const initialDate = initial$('#date').text()

    const secondRes = await fetch(next.url + '/ssr-forced', {
      redirect: 'manual',
    })
    expect(secondRes.status).toBe(200)

    const secondHtml = await secondRes.text()
    const second$ = cheerio.load(secondHtml)

    expect(second$('#page').text()).toBe('/ssr-forced')
    const secondDate = second$('#date').text()

    expect(secondDate).not.toBe(initialDate)
  })

  test.describe('useSearchParams', () => {
    test.describe('client', () => {
      test('should bailout to client rendering - with suspense boundary', async ({ browser }) => {
        const url = '/hooks/use-search-params/with-suspense?first=value&second=other&third'
        await openPage(browser, next, url)

        expect(await textOf(browser, '#params-first')).toBe('value')
        expect(await textOf(browser, '#params-second')).toBe('other')
        await browser.locator('#params-third').waitFor({ state: 'attached', timeout: 5_000 })
        expect(await browser.locator('#params-third').textContent()).toBe('')
        expect(await textOf(browser, '#params-not-real')).toBe('N/A')

        const $ = await render$(next, url)
        // dynamic page doesn't have bail out
        expect($('html#__next_error__').length).toBe(0)
        expect($('meta[content=noindex]').length).toBe(0)
      })

      test.skip('should have empty search params on force-static', async ({ browser }) => {
        await openPage(
          browser,
          next,
          '/hooks/use-search-params/force-static?first=value&second=other&third'
        )

        expect(await textOf(browser, '#params-first')).toBe('N/A')
        expect(await textOf(browser, '#params-second')).toBe('N/A')
        expect(await textOf(browser, '#params-third')).toBe('N/A')
        expect(await textOf(browser, '#params-not-real')).toBe('N/A')

        await browser.locator('#to-use-search-params').click({ timeout: 5_000 })
        await browser.locator('#hooks-use-search-params').waitFor({ timeout: 10_000 })

        // Should not be empty after navigating to another page with useSearchParams
        expect(await textOf(browser, '#params-first')).toBe('1')
        expect(await textOf(browser, '#params-second')).toBe('2')
        expect(await textOf(browser, '#params-third')).toBe('3')
        expect(await textOf(browser, '#params-not-real')).toBe('N/A')
      })

      // TODO-APP: re-enable after investigating rewrite params
      if (!isNextDeploy) {
        test('should have values from canonical url on rewrite', async ({ browser }) => {
          await openPage(browser, next, '/rewritten-use-search-params?first=a&second=b&third=c')

          expect(await textOf(browser, '#params-first')).toBe('a')
          expect(await textOf(browser, '#params-second')).toBe('b')
          expect(await textOf(browser, '#params-third')).toBe('c')
          expect(await textOf(browser, '#params-not-real')).toBe('N/A')
        })
      }
    })
    // Don't run these tests in development mode since they won't be statically generated
    if (!isNextDev) {
      test.describe('server response', () => {
        test('should bailout to client rendering - with suspense boundary', async () => {
          const res = await fetch(next.url + '/hooks/use-search-params/with-suspense')
          const html = await res.text()
          expect(html).toContain('<p>search params suspense</p>')
        })

        test.skip('should have empty search params on force-static', async () => {
          const res = await fetch(
            next.url + '/hooks/use-search-params/force-static?first=value&second=other&third'
          )
          const html = await res.text()

          // Should not bail out to client rendering
          expect(html).not.toContain('<p>search params suspense</p>')

          // Use empty search params instead
          const $ = cheerio.load(html)
          expect($('#params-first').text()).toBe('N/A')
          expect($('#params-second').text()).toBe('N/A')
          expect($('#params-third').text()).toBe('N/A')
          expect($('#params-not-real').text()).toBe('N/A')
        })
      })
    }
  })

  test.describe('usePathname', () => {
    test('should have the correct values', async ({ browser }) => {
      const $ = await render$(next, '/hooks/use-pathname/slug')
      expect($('#pathname').text()).toContain('/hooks/use-pathname/slug')

      await openPage(browser, next, '/hooks/use-pathname/slug')

      expect(await textOf(browser, '#pathname')).toBe('/hooks/use-pathname/slug')
    })

    test('should have values from canonical url on rewrite', async ({ browser }) => {
      await openPage(browser, next, '/rewritten-use-pathname')

      expect(await textOf(browser, '#pathname')).toBe('/rewritten-use-pathname')
    })
  })
}

export function registerFetchCacheTests({
  next,
  isNextDev,
  isNextStart,
  isNextDeploy,
}: AppStaticContext) {
  test('should honor fetch cache correctly', async () => {
    await expect(async () => {
      const res = await fetch(next.url + '/variable-revalidate/revalidate-3')
      expect(res.status).toBe(200)
      const html = await res.text()
      const $ = cheerio.load(html)

      const layoutData = $('#layout-data').text()
      const pageData = $('#page-data').text()
      const pageData2 = $('#page-data-2').text()

      const res2 = await fetch(next.url + '/variable-revalidate/revalidate-3')
      expect(res2.status).toBe(200)
      const html2 = await res2.text()
      const $2 = cheerio.load(html2)

      expect($2('#layout-data').text()).toBe(layoutData)
      expect($2('#page-data').text()).toBe(pageData)
      expect($2('#page-data-2').text()).toBe(pageData2)
      expect(pageData).toBe(pageData2)
    }).toPass({ timeout: 30_000, intervals: [1_000] })

    if (isNextStart) {
      expect(await next.get<string>('cliOutput')).toContain(
        `Page "/variable-revalidate-edge/revalidate-3" is using runtime = 'edge' which is currently incompatible with dynamic = 'force-static'. Please remove either "runtime" or "force-static" for correct behavior`
      )
    }
  })

  test('should honor fetch cache correctly (edge)', async () => {
    await expect(async () => {
      const res = await fetch(next.url + '/variable-revalidate-edge/revalidate-3')
      expect(res.status).toBe(200)
      const html = await res.text()
      const $ = cheerio.load(html)

      // the test cache handler is simple and doesn't share
      // state across workers so not guaranteed to have cache hit
      if (!(isNextDeploy && process.env.CUSTOM_CACHE_HANDLER)) {
        const layoutData = $('#layout-data').text()
        const pageData = $('#page-data').text()

        const res2 = await fetch(next.url + '/variable-revalidate-edge/revalidate-3')
        expect(res2.status).toBe(200)
        const html2 = await res2.text()
        const $2 = cheerio.load(html2)

        expect($2('#layout-data').text()).toBe(layoutData)
        expect($2('#page-data').text()).toBe(pageData)
      }
    }).toPass({ timeout: 20_000, intervals: [500] })
  })

  test('should cache correctly with authorization header and revalidate', async () => {
    await expect(async () => {
      const res = await fetch(next.url + '/variable-revalidate/authorization')
      expect(res.status).toBe(200)
      const html = await res.text()
      const $ = cheerio.load(html)

      const layoutData = $('#layout-data').text()
      const pageData = $('#page-data').text()

      const res2 = await fetch(next.url + '/variable-revalidate/authorization')
      expect(res2.status).toBe(200)
      const html2 = await res2.text()
      const $2 = cheerio.load(html2)

      // this relies on ISR level cache which isn't
      // applied in dev
      if (!isNextDev) {
        expect($2('#layout-data').text()).toBe(layoutData)
        expect($2('#page-data').text()).toBe(pageData)
      }
    }).toPass({ timeout: 30_000, intervals: [1_000] })
  })

  test('should skip fetch cache when an authorization header is present after dynamic usage', async () => {
    const initialReq = await fetch(next.url + '/variable-revalidate/authorization/route-cookies')
    const initialJson = await initialReq.json()

    await expect(async () => {
      const req = await fetch(next.url + '/variable-revalidate/authorization/route-cookies')
      const json = await req.json()

      expect(json).not.toEqual(initialJson)
    }).toPass({ timeout: 3_000, intervals: [500] })
  })

  test('should skip fetch cache when accessing request properties', async () => {
    const initialReq = await fetch(next.url + '/variable-revalidate/authorization/route-request')
    const initialJson = await initialReq.json()

    await expect(async () => {
      const req = await fetch(next.url + '/variable-revalidate/authorization/route-request')
      const json = await req.json()

      expect(json).not.toEqual(initialJson)
    }).toPass({ timeout: 3_000, intervals: [500] })
  })

  test('should not cache correctly with POST method request init', async () => {
    const res = await fetch(next.url + '/variable-revalidate-edge/post-method-request')
    expect(res.status).toBe(200)
    const html = await res.text()
    const $ = cheerio.load(html)

    const pageData2 = $('#page-data2').text()

    for (let i = 0; i < 3; i++) {
      const res2 = await fetch(next.url + '/variable-revalidate-edge/post-method-request')
      expect(res2.status).toBe(200)
      const html2 = await res2.text()
      const $2 = cheerio.load(html2)

      expect($2('#page-data2').text()).not.toBe(pageData2)
    }
  })

  test('should cache correctly with post method and revalidate', async () => {
    await expect(async () => {
      const res = await fetch(next.url + '/variable-revalidate/post-method')
      expect(res.status).toBe(200)
      const html = await res.text()
      const $ = cheerio.load(html)

      const layoutData = $('#layout-data').text()
      const pageData = $('#page-data').text()
      const dataBody1 = $('#data-body1').text()
      const dataBody2 = $('#data-body2').text()
      const dataBody3 = $('#data-body3').text()
      const dataBody4 = $('#data-body4').text()
      const dataBody5 = $('#data-body5').text()

      expect(dataBody1).not.toBe(dataBody2)
      expect(dataBody2).not.toBe(dataBody3)
      expect(dataBody3).not.toBe(dataBody4)
      expect(dataBody4).not.toBe(dataBody5)

      const res2 = await fetch(next.url + '/variable-revalidate/post-method')
      expect(res2.status).toBe(200)
      const html2 = await res2.text()
      const $2 = cheerio.load(html2)

      expect($2('#layout-data').text()).toBe(layoutData)
      expect($2('#page-data').text()).toBe(pageData)
      expect($2('#data-body1').text()).toBe(dataBody1)
      expect($2('#data-body2').text()).toBe(dataBody2)
      expect($2('#data-body3').text()).toBe(dataBody3)
      expect($2('#data-body4').text()).toBe(dataBody4)
      expect($2('#data-body5').text()).toBe(dataBody5)
    }).toPass({ timeout: 30_000, intervals: [1_000] })
  })

  test('should not cache similar iterable request bodies', async () => {
    const clearCacheResponse = await fetch(
      next.url + '/variable-revalidate/post-method-iterable/revalidate',
      { method: 'POST' }
    )
    expect(clearCacheResponse.status).toBe(200)

    // Not `toPass`, which cuts off a try that outlasts its 500 ms: `retry()` lets it finish.
    await retry(
      async () => {
        const res = await fetch(next.url + '/variable-revalidate/post-method-iterable')
        expect(res.status).toBe(200)
        const html = await res.text()
        const $ = cheerio.load(html)

        const dataEmptyBody1 = $('#data-empty-body1').text()
        const dataEmptyBody2 = $('#data-empty-body2').text()
        const dataEmptyBody3 = $('#data-empty-body3').text()
        const dataIterableBody1 = $('#data-iterable-body1').text()
        const dataIterableBody2 = $('#data-iterable-body2').text()

        expect(dataEmptyBody1).not.toBe(dataEmptyBody2)
        expect(dataEmptyBody1).not.toBe(dataEmptyBody3)
        expect(dataEmptyBody2).not.toBe(dataEmptyBody3)

        expect(dataIterableBody1).not.toBe(dataIterableBody2)

        const res2 = await fetch(next.url + '/variable-revalidate/post-method-iterable')
        expect(res2.status).toBe(200)
        const html2 = await res2.text()
        const $2 = cheerio.load(html2)

        expect($2('#data-empty-body1').text()).toBe(dataEmptyBody1)
        expect($2('#data-empty-body2').text()).toBe(dataEmptyBody2)
        expect($2('#data-empty-body3').text()).toBe(dataEmptyBody3)
        expect($2('#data-iterable-body1').text()).toBe(dataIterableBody1)
        expect($2('#data-iterable-body2').text()).toBe(dataIterableBody2)
        // TODO: Unreliable on Vercel
      },
      isNextDeploy ? 3000 : 500
    )
  })

  test('should cache correctly with post method and revalidate edge', async () => {
    await expect(async () => {
      const res = await fetch(next.url + '/variable-revalidate-edge/post-method')
      expect(res.status).toBe(200)
      const html = await res.text()
      const $ = cheerio.load(html)

      const layoutData = $('#layout-data').text()
      const pageData = $('#page-data').text()
      const dataBody1 = $('#data-body1').text()
      const dataBody2 = $('#data-body2').text()
      const dataBody3 = $('#data-body3').text()
      const dataBody4 = $('#data-body4').text()

      const res2 = await fetch(next.url + '/variable-revalidate-edge/post-method')
      expect(res2.status).toBe(200)
      const html2 = await res2.text()
      const $2 = cheerio.load(html2)

      expect($2('#layout-data').text()).toBe(layoutData)
      expect($2('#page-data').text()).toBe(pageData)
      expect($2('#data-body1').text()).toBe(dataBody1)
      expect($2('#data-body2').text()).toBe(dataBody2)
      expect($2('#data-body3').text()).toBe(dataBody3)
      expect($2('#data-body4').text()).toBe(dataBody4)
    }).toPass({ timeout: 30_000, intervals: [1_000] })
  })

  test('should cache correctly with POST method and revalidate', async () => {
    await expect(async () => {
      const res = await fetch(next.url + '/variable-revalidate/post-method')
      expect(res.status).toBe(200)
      const html = await res.text()
      const $ = cheerio.load(html)

      const layoutData = $('#layout-data').text()
      const pageData = $('#page-data').text()

      const res2 = await fetch(next.url + '/variable-revalidate/post-method')
      expect(res2.status).toBe(200)
      const html2 = await res2.text()
      const $2 = cheerio.load(html2)

      expect($2('#layout-data').text()).toBe(layoutData)
      expect($2('#page-data').text()).toBe(pageData)
    }).toPass({ timeout: 30_000, intervals: [1_000] })
  })

  test('should cache correctly with cookie header and revalidate', async () => {
    await expect(async () => {
      const res = await fetch(next.url + '/variable-revalidate/cookie')
      expect(res.status).toBe(200)
      const html = await res.text()
      const $ = cheerio.load(html)

      const layoutData = $('#layout-data').text()
      const pageData = $('#page-data').text()

      const res2 = await fetch(next.url + '/variable-revalidate/cookie')
      expect(res2.status).toBe(200)
      const html2 = await res2.text()
      const $2 = cheerio.load(html2)

      // this relies on ISR level cache which isn't
      // applied in dev
      if (!isNextDev) {
        expect($2('#layout-data').text()).toBe(layoutData)
        expect($2('#page-data').text()).toBe(pageData)
      }
    }).toPass({ timeout: 30_000, intervals: [1_000] })
  })

  test('should cache correctly with utf8 encoding', async () => {
    await expect(async () => {
      const res = await fetch(next.url + '/variable-revalidate/encoding')
      expect(res.status).toBe(200)
      const html = await res.text()
      const $ = cheerio.load(html)

      const layoutData = $('#layout-data').text()
      const pageData = $('#page-data').text()

      expect(JSON.parse(pageData).jp).toBe('超鬼畜！激辛ボム兵スピンジャンプ　Bomb Spin Jump')

      const res2 = await fetch(next.url + '/variable-revalidate/encoding')
      expect(res2.status).toBe(200)
      const html2 = await res2.text()
      const $2 = cheerio.load(html2)

      expect($2('#layout-data').text()).toBe(layoutData)
      expect($2('#page-data').text()).toBe(pageData)
    }).toPass({ timeout: 30_000, intervals: [1_000] })
  })

  test('should cache correctly with utf8 encoding edge', async () => {
    await expect(async () => {
      const res = await fetch(next.url + '/variable-revalidate-edge/encoding')
      expect(res.status).toBe(200)
      const html = await res.text()
      const $ = cheerio.load(html)

      const layoutData = $('#layout-data').text()
      const pageData = $('#page-data').text()

      expect(JSON.parse(pageData).jp).toBe('超鬼畜！激辛ボム兵スピンジャンプ　Bomb Spin Jump')

      const res2 = await fetch(next.url + '/variable-revalidate-edge/encoding')
      expect(res2.status).toBe(200)
      const html2 = await res2.text()
      const $2 = cheerio.load(html2)

      expect($2('#layout-data').text()).toBe(layoutData)
      expect($2('#page-data').text()).toBe(pageData)
    }).toPass({ timeout: 30_000, intervals: [1_000] })
  })

  test('should cache correctly handle JSON body', async () => {
    await expect(async () => {
      const res = await fetch(next.url + '/variable-revalidate-edge/body')
      expect(res.status).toBe(200)
      const html = await res.text()
      const $ = cheerio.load(html)

      const layoutData = $('#layout-data').text()
      const pageData = $('#page-data').text()

      expect(pageData).toBe('{"hello":"world"}')

      const res2 = await fetch(next.url + '/variable-revalidate-edge/body')
      expect(res2.status).toBe(200)
      const html2 = await res2.text()
      const $2 = cheerio.load(html2)

      expect($2('#layout-data').text()).toBe(layoutData)
      expect($2('#page-data').text()).toBe(pageData)
    }).toPass({ timeout: 20_000, intervals: [500] })
  })
}

export function registerCacheApiTests({
  next,
  isNextDev,
  isNextStart,
  isNextDeploy,
}: AppStaticContext) {
  test.describe('unstable_noStore', () => {
    test('should opt-out of static optimization', async () => {
      const res = await fetch(next.url + '/no-store/dynamic')
      const html = await res.text()
      const data = cheerio.load(html)('#uncached-data').text()
      const res2 = await fetch(next.url + '/no-store/dynamic')
      const html2 = await res2.text()
      const data2 = cheerio.load(html2)('#uncached-data').text()

      expect(data).not.toEqual(data2)
    })

    test('should not opt-out of static optimization when used in next/cache', async () => {
      const res = await fetch(next.url + '/no-store/static')
      const html = await res.text()
      const data = cheerio.load(html)('#data').text()
      const res2 = await fetch(next.url + '/no-store/static')
      const html2 = await res2.text()
      const data2 = cheerio.load(html2)('#data').text()

      expect(data).toEqual(data2)
    })
  })

  test.describe('unstable_cache', () => {
    test('should retrieve the same value on second request', async () => {
      async function fetchCachedData() {
        const res = await fetch(next.url + '/unstable-cache/dynamic')
        return cheerio
          .load(await res.text())('#cached-data')
          .text()
      }

      if (isNextDeploy) {
        // The shared Data Cache is eventually consistent across lambda
        // instances: a request can land before another instance's write is
        // visible and recompute. Poll until two consecutive reads agree,
        // which is the consistency the deployed cache provides.
        await expect(async () => {
          expect(await fetchCachedData()).toEqual(await fetchCachedData())
        }).toPass({ timeout: 3_000, intervals: [500] })
      } else {
        expect(await fetchCachedData()).toEqual(await fetchCachedData())
      }
    })

    test('should bypass cache in draft mode', async () => {
      const draftRes = await fetch(next.url + '/api/draft-mode?status=enable')
      const setCookie = draftRes.headers.get('set-cookie')
      const cookieHeader = { Cookie: setCookie?.split(';', 1)[0] ?? '' }

      expect(cookieHeader.Cookie).toBeTruthy()

      const res = await fetch(next.url + '/unstable-cache/dynamic', {
        headers: cookieHeader,
      })
      const html = await res.text()
      const data = cheerio.load(html)('#cached-data').text()
      const res2 = await fetch(next.url + '/unstable-cache/dynamic', {
        headers: cookieHeader,
      })
      const html2 = await res2.text()
      const data2 = cheerio.load(html2)('#cached-data').text()

      expect(data).not.toEqual(data2)
    })

    test('should not cache new result in draft mode', async () => {
      const draftRes = await fetch(next.url + '/api/draft-mode?status=enable')
      const setCookie = draftRes.headers.get('set-cookie')
      const cookieHeader = { Cookie: setCookie?.split(';', 1)[0] ?? '' }

      expect(cookieHeader.Cookie).toBeTruthy()

      const res = await fetch(next.url + '/unstable-cache/dynamic', {
        headers: cookieHeader,
      })
      const html = await res.text()
      const data = cheerio.load(html)('#cached-data').text()

      const res2 = await fetch(next.url + '/unstable-cache/dynamic')
      const html2 = await res2.text()
      const data2 = cheerio.load(html2)('#cached-data').text()

      expect(data).not.toEqual(data2)
    })

    test('should be able to read the draft mode status', async () => {
      let $ = await render$(next, '/unstable-cache/dynamic')
      expect($('#draft-mode-enabled').text()).toBe('draft mode enabled: false')

      const draftRes = await fetch(next.url + '/api/draft-mode?status=enable')
      const setCookie = draftRes.headers.get('set-cookie')
      const cookieHeader = { Cookie: setCookie?.split(';', 1)[0] ?? '' }

      $ = await render$(next, '/unstable-cache/dynamic', {
        headers: cookieHeader,
      })

      expect($('#draft-mode-enabled').text()).toBe('draft mode enabled: true')
    })

    test('should not error when retrieving the value undefined', async () => {
      const res = await fetch(next.url + '/unstable-cache/dynamic-undefined')
      const html = await res.text()
      const data = cheerio.load(html)('#cached-data').text()
      const res2 = await fetch(next.url + '/unstable-cache/dynamic-undefined')
      const html2 = await res2.text()
      const data2 = cheerio.load(html2)('#cached-data').text()

      expect(data).toEqual(data2)
      expect(data).toEqual('typeof cachedData: undefined')
    })

    test.each(['no-store', 'no-cache'])(
      'should not error when calling a fetch %s',
      async (cache, { browser }) => {
        await openPage(browser, next, `/unstable-cache/fetch/${cache}`)

        const first = await textOf(browser, '#data', 10_000)
        expect(first).not.toBe('')

        // Ensure the data is the same after 3 refreshes.
        for (let i = 0; i < 3; i++) {
          await browser.reload()
          const refreshed = await textOf(browser, '#data', 10_000)
          expect(refreshed).toEqual(first)
        }
      }
    )
  })

  test('should keep querystring on static page', async ({ browser }) => {
    await openPage(browser, next, '/blog/tim?message=hello-world')
    const checkUrl = async () =>
      expect(await browser.url()).toBe(next.url + '/blog/tim?message=hello-world')

    await checkUrl()
    await setTimeout(1000)
    await checkUrl()
  })

  test.describe('Incremental cache limits', () => {
    if (process.env.CUSTOM_CACHE_HANDLER && isNextStart) {
      test('should cache large data when using custom cache handler and force-cache mode', async () => {
        const resp1 = await fetch(next.url + '/force-cache/large-data')
        const resp1Text = await resp1.text()
        const dom1 = cheerio.load(resp1Text)

        const resp2 = await fetch(next.url + '/force-cache/large-data')
        const resp2Text = await resp2.text()
        const dom2 = cheerio.load(resp2Text)

        const data1 = dom1('#now').text()
        const data2 = dom2('#now').text()
        expect(data1 && data2).toBeTruthy()
        expect(data1).toEqual(data2)
      })
    }
    if (!process.env.CUSTOM_CACHE_HANDLER && isNextStart) {
      test('should load data only at build time even if response data size is greater than 2MB and FetchCache is possible', async () => {
        const cliOutputStart = (await next.get<string>('cliOutput')).length
        const resp1 = await fetch(next.url + '/force-cache/large-data')
        const resp1Text = await resp1.text()
        const dom1 = cheerio.load(resp1Text)

        const resp2 = await fetch(next.url + '/force-cache/large-data')
        const resp2Text = await resp2.text()
        const dom2 = cheerio.load(resp2Text)

        const data1 = dom1('#now').text()
        const data2 = dom2('#now').text()
        expect(data1 && data2).toBeTruthy()
        expect(data1).toEqual(data2)
        expect(
          (await next.get<string>('cliOutput')).substring(cliOutputStart).match(/Load data/g)
        ).toBeNull()
      })
    }
    if (!process.env.CUSTOM_CACHE_HANDLER && isNextDev) {
      test('should not cache request if response data size is greater than 2MB and FetchCache is possible in development mode', async () => {
        const cliOutputStart = (await next.get<string>('cliOutput')).length
        const resp1 = await fetch(next.url + '/force-cache/large-data')
        const resp1Text = await resp1.text()
        const dom1 = cheerio.load(resp1Text)

        const resp2 = await fetch(next.url + '/force-cache/large-data')
        const resp2Text = await resp2.text()
        const dom2 = cheerio.load(resp2Text)

        const data1 = dom1('#now').text()
        const data2 = dom2('#now').text()
        expect(data1 && data2).toBeTruthy()
        expect(data1).not.toEqual(data2)

        await expect(async () => {
          expect(
            (await next.get<string>('cliOutput')).substring(cliOutputStart).match(/Load data/g)!
              .length
          ).toBe(2)
          expect(
            stripVTControlCharacters(
              (await next.get<string>('cliOutput')).substring(cliOutputStart)
            )
          ).toMatch(
            /Failed to set Next.js data cache for http:\/\/localhost:.*?\/api\/large-data, items over 2MB can not be cached/
          )
        }).toPass({ timeout: 30_000, intervals: [1_000] })
      })
    }
    if (process.env.CUSTOM_CACHE_HANDLER && isNextDev) {
      test('should cache request if response data size is greater than 2MB in development mode', async () => {
        const cliOutputStart = (await next.get<string>('cliOutput')).length
        const resp1 = await fetch(next.url + '/force-cache/large-data')
        const resp1Text = await resp1.text()
        const dom1 = cheerio.load(resp1Text)

        const resp2 = await fetch(next.url + '/force-cache/large-data')
        const resp2Text = await resp2.text()
        const dom2 = cheerio.load(resp2Text)

        const data1 = dom1('#now').text()
        const data2 = dom2('#now').text()
        expect(data1 && data2).toBeTruthy()
        expect(data1).toEqual(data2)

        await expect(async () => {
          expect(
            (await next.get<string>('cliOutput')).substring(cliOutputStart).match(/Load data/g)!
              .length
          ).toBe(1)
        }).toPass({ timeout: 30_000, intervals: [1_000] })

        expect((await next.get<string>('cliOutput')).substring(cliOutputStart)).not.toMatch(
          /Failed to set Next.js data cache for http:\/\/localhost:.*?\/api\/large-data, items over 2MB can not be cached/
        )
      })
    }
  })

  test('should build dynamic param with edge runtime correctly', async ({ browser }) => {
    await openPage(browser, next, '/dynamic-param-edge/hello')
    expect(await textOf(browser, '#slug')).toBe('hello')
  })

  test.describe('updateTag/revalidateTag', () => {
    test('should throw error when updateTag is called in route handler', async () => {
      const res = await fetch(next.url + '/api/update-tag-error')
      const data = await res.json()

      expect(data.error).toContain('updateTag can only be called from within a Server Action')
    })

    test('should successfully update tag when called from server action', async ({ browser }) => {
      // First fetch to get initial data
      await openPage(browser, next, '/update-tag-test')
      const initialData = JSON.parse(await textOf(browser, '#data'))

      await expect(async () => {
        // Click update button to trigger server action with updateTag
        await browser.locator('#update-button').click({ timeout: 5_000 })

        // Refresh the page to see if cache was invalidated
        await browser.reload()
        const newData = JSON.parse(await textOf(browser, '#data'))

        // Data should be different after updateTag (immediate expiration)
        expect(newData).not.toEqual(initialData)
      }).toPass({ timeout: 3_000, intervals: [500] })
    })

    test('revalidateTag work with max profile in server actions', async ({ browser }) => {
      // First fetch to get initial data
      await openPage(browser, next, '/update-tag-test')
      const initialData = JSON.parse(await textOf(browser, '#data'))

      // Click revalidate button to trigger server action with revalidateTag(..., 'max')
      await browser.locator('#revalidate-button').click({ timeout: 5_000 })

      // The behavior with 'max' profile would be stale-while-revalidate
      // Initial request after revalidation might still show stale data
      let dataAfterRevalidate
      await expect(async () => {
        await browser.reload()
        dataAfterRevalidate = JSON.parse(await textOf(browser, '#data'))

        expect(dataAfterRevalidate).toBeDefined()
        expect(dataAfterRevalidate).not.toBe(initialData)
      }).toPass({ timeout: 3_000, intervals: [500] })

      if (isNextStart) {
        // give second so tag isn't still stale state
        await setTimeout(1000)

        const res1 = await fetch(next.url + '/update-tag-test')
        const body1 = await res1.text()
        const cacheHeader1 = res1.headers.get('x-nextjs-cache')

        expect(res1.status).toBe(200)
        expect(cacheHeader1).toBeDefined()
        expect(cacheHeader1).not.toBe('MISS')

        const res2 = await fetch(next.url + '/update-tag-test')
        const body2 = await res2.text()
        const cacheHeader2 = res2.headers.get('x-nextjs-cache')

        expect(res2.status).toBe(200)
        expect(cacheHeader2).toBeDefined()
        expect(cacheHeader2).not.toBe('MISS')
        expect(body1).toBe(body2)
      }
    })

    // Runtime logs aren't queryable in deploy mode
    if (!isNextDeploy) {
      test('should show deprecation warning for revalidateTag without second argument', async ({
        browser,
      }) => {
        const cliOutputStart = (await next.get<string>('cliOutput')).length

        await openPage(browser, next, '/update-tag-test')

        await expect(async () => {
          // Click deprecated button to trigger server action with revalidateTag (no second arg)
          await browser.locator('#deprecated-button').click({ timeout: 5_000 })
          const output = (await next.get<string>('cliOutput')).substring(cliOutputStart)
          expect(output).toContain('"revalidateTag" without the second argument is now deprecated')
        }).toPass({ timeout: 3_000, intervals: [500] })
      })
    }
  })
}

export function registerTagRevalidationTests({ next, isNextStart }: AppStaticContext) {
  test.each([
    {
      type: 'edge route handler',
      revalidateApi: '/api/revalidate-tag-edge',
    },
    {
      type: 'node route handler',
      revalidateApi: '/api/revalidate-tag-node',
    },
  ])('it should revalidate tag correctly with $type', async ({ revalidateApi }) => {
    const initRes = await fetch(next.url + '/variable-revalidate/revalidate-360')
    const html = await initRes.text()
    const $ = cheerio.load(html)
    const initLayoutData = $('#layout-data').text()
    const initPageData = $('#page-data').text()
    const initNestedCacheData = $('#nested-cache').text()

    const routeHandlerRes = await fetch(next.url + '/route-handler/revalidate-360')
    const initRouteHandlerData = await routeHandlerRes.json()

    const edgeRouteHandlerRes = await fetch(next.url + '/route-handler-edge/revalidate-360')
    const initEdgeRouteHandlerRes = await edgeRouteHandlerRes.json()

    expect(initLayoutData).toBeTruthy()
    expect(initPageData).toBeTruthy()

    await expect(async () => {
      const revalidateRes = await fetch(next.url + `${revalidateApi}?tag=app-static:thankyounext`)
      expect((await revalidateRes.json()).revalidated).toBe(true)

      const newRes = await fetch(next.url + '/variable-revalidate/revalidate-360')
      const cacheHeader = newRes.headers.get('x-nextjs-cache')

      if (isNextStart && cacheHeader) {
        expect(cacheHeader).toBe('MISS')
      }
      const newHtml = await newRes.text()
      const new$ = cheerio.load(newHtml)
      const newLayoutData = new$('#layout-data').text()
      const newPageData = new$('#page-data').text()
      const newNestedCacheData = new$('#nested-cache').text()

      const newRouteHandlerRes = await fetch(next.url + '/route-handler/revalidate-360')
      const newRouteHandlerData = await newRouteHandlerRes.json()

      const newEdgeRouteHandlerRes = await fetch(next.url + '/route-handler-edge/revalidate-360')
      const newEdgeRouteHandlerData = await newEdgeRouteHandlerRes.json()

      expect(newLayoutData).toBeTruthy()
      expect(newPageData).toBeTruthy()
      expect(newRouteHandlerData).toBeTruthy()
      expect(newEdgeRouteHandlerData).toBeTruthy()
      expect(newLayoutData).not.toBe(initLayoutData)
      expect(newPageData).not.toBe(initPageData)
      expect(newNestedCacheData).not.toBe(initNestedCacheData)
      expect(newRouteHandlerData).not.toEqual(initRouteHandlerData)
      expect(newEdgeRouteHandlerData).not.toEqual(initEdgeRouteHandlerRes)
    }).toPass({ timeout: 30_000, intervals: [1_000] })
  })
}

export function registerConfigRevalidationTests({ next }: AppStaticContext) {
  test('should revalidate correctly with config and fetch revalidate', async () => {
    const initial$ = await render$(next, '/variable-config-revalidate/revalidate-3')
    const initialDate = initial$('#date').text()
    const initialRandomData = initial$('#random-data').text()

    expect(initialDate).toBeTruthy()
    expect(initialRandomData).toBeTruthy()

    let prevInitialDate = ''
    let prevInitialRandomData = ''

    // wait for a fresh revalidation
    await expect(async () => {
      const $ = await render$(next, '/variable-config-revalidate/revalidate-3')
      prevInitialDate = $('#date').text()
      prevInitialRandomData = $('#random-data').text()

      expect(prevInitialDate).not.toBe(initialDate)
      expect(prevInitialRandomData).not.toBe(initialRandomData)
    }).toPass({ timeout: 30_000, intervals: [1_000] })

    // the date should revalidate first after 3 seconds
    // while the fetch data stays in place for 9 seconds
    await expect(async () => {
      const $ = await render$(next, '/variable-config-revalidate/revalidate-3')
      const curDate = $('#date').text()
      const curRandomData = $('#random-data').text()

      expect(curDate).not.toBe(prevInitialDate)
      expect(curRandomData).not.toBe(prevInitialRandomData)

      prevInitialDate = curDate
      prevInitialRandomData = curRandomData
    }).toPass({ timeout: 30_000, intervals: [1_000] })
  })
}

export function registerPagesCacheTests({ next }: AppStaticContext) {
  test.each([
    { pathname: '/unstable-cache-node' },
    { pathname: '/unstable-cache-edge' },
    { pathname: '/api/unstable-cache-node' },
    { pathname: '/api/unstable-cache-edge' },
  ])('unstable-cache should work in pages$pathname', async ({ pathname }) => {
    let res = await fetch(next.url + pathname)
    expect(res.status).toBe(200)
    const isApi = pathname.startsWith('/api')
    let prevData: any

    if (isApi) {
      prevData = await res.json()
    } else {
      const $ = cheerio.load(await res.text())
      prevData = JSON.parse($('#props').text())
    }

    expect(prevData.data.random).toBeTruthy()

    await expect(async () => {
      res = await fetch(next.url + pathname)
      expect(res.status).toBe(200)

      let curData
      if (isApi) {
        curData = await res.json()
      } else {
        const $ = cheerio.load(await res.text())
        curData = JSON.parse($('#props').text())
      }

      try {
        expect(curData.data.random).toBeTruthy()
        expect(curData.data.random).toBe(prevData.data.random)
      } finally {
        prevData = curData
      }
    }).toPass({ timeout: 3_000, intervals: [500] })
  })
}

export function registerFetchPolicyTests({ next }: AppStaticContext) {
  test('should cache correctly for fetchCache = default-cache', async () => {
    const res = await fetch(next.url + '/default-cache')
    expect(res.status).toBe(200)

    let prevHtml = await res.text()
    let prev$ = cheerio.load(prevHtml)

    await expect(async () => {
      const curRes = await fetch(next.url + '/default-cache')
      expect(curRes.status).toBe(200)

      const curHtml = await curRes.text()
      const cur$ = cheerio.load(curHtml)

      try {
        expect(cur$('#data-no-cache').text()).not.toBe(prev$('#data-no-cache').text())
        expect(cur$('#data-force-cache').text()).toBe(prev$('#data-force-cache').text())
        expect(cur$('#data-revalidate-cache').text()).toBe(prev$('#data-revalidate-cache').text())
        expect(cur$('#data-revalidate-and-fetch-cache').text()).toBe(
          prev$('#data-revalidate-and-fetch-cache').text()
        )
        expect(cur$('#data-revalidate-and-fetch-cache').text()).toBe(
          prev$('#data-revalidate-and-fetch-cache').text()
        )

        expect(cur$('#data-auto-cache').text()).not.toBe(prev$('data-auto-cache').text())
      } finally {
        prevHtml = curHtml
        prev$ = cur$
      }
    }).toPass({ timeout: 30_000, intervals: [1_000] })
  })

  test('should cache correctly when accessing search params opts into dynamic rendering', async () => {
    const res = await fetch(next.url + '/default-cache-search-params')
    expect(res.status).toBe(200)

    let prevHtml = await res.text()
    let prev$ = cheerio.load(prevHtml)

    await expect(async () => {
      const curRes = await fetch(next.url + '/default-cache-search-params')
      expect(curRes.status).toBe(200)

      const curHtml = await curRes.text()
      const cur$ = cheerio.load(curHtml)

      expect(cur$('#data-default-cache').text()).not.toBe(prev$('#data-default-cache').text())
      expect(cur$('#data-request-cache').text()).not.toBe(prev$('#data-request-cache').text())
      expect(cur$('#data-cache-auto').text()).not.toBe(prev$('#data-cache-auto').text())
    }).toPass({ timeout: 3_000, intervals: [500] })
  })

  test('should cache correctly for fetchCache = force-cache', async () => {
    const res = await fetch(next.url + '/force-cache')
    expect(res.status).toBe(200)

    let prevHtml = await res.text()
    let prev$ = cheerio.load(prevHtml)

    await expect(async () => {
      const curRes = await fetch(next.url + '/force-cache')
      expect(curRes.status).toBe(200)

      const curHtml = await curRes.text()
      const cur$ = cheerio.load(curHtml)

      expect(cur$('#data-no-cache').text()).toBe(prev$('#data-no-cache').text())
      expect(cur$('#data-force-cache').text()).toBe(prev$('#data-force-cache').text())
      expect(cur$('#data-revalidate-cache').text()).toBe(prev$('#data-revalidate-cache').text())
      expect(cur$('#data-revalidate-and-fetch-cache').text()).toBe(
        prev$('#data-revalidate-and-fetch-cache').text()
      )
      expect(cur$('#data-auto-cache').text()).toBe(prev$('#data-auto-cache').text())
    }).toPass({ timeout: 3_000, intervals: [500] })
  })

  test('should cache correctly for cache: "force-cache" and "revalidate"', async () => {
    let prevValue = ''
    await expect(async () => {
      const res = await fetch(next.url + '/force-cache-revalidate')
      expect(res.status).toBe(200)

      let prevHtml = await res.text()
      let prev$ = cheerio.load(prevHtml)

      const curRes = await fetch(next.url + '/force-cache-revalidate')
      expect(curRes.status).toBe(200)

      const curHtml = await curRes.text()
      const cur$ = cheerio.load(curHtml)

      expect(cur$('#data-force-cache').text()).toBe(prev$('#data-force-cache').text())

      prevValue = cur$('#data-force-cache').text()
    }).toPass({ timeout: 3_000, intervals: [500] })

    await expect(async () => {
      const curRes = await fetch(next.url + '/force-cache-revalidate')
      expect(curRes.status).toBe(200)

      const curHtml = await curRes.text()
      const cur$ = cheerio.load(curHtml)

      expect(cur$('#data-force-cache').text()).not.toBe(prevValue)
    }).toPass({ timeout: 10_000, intervals: [500] })
  })

  test('should cache correctly for cache: no-store', async () => {
    const res = await fetch(next.url + '/fetch-no-cache')
    expect(res.status).toBe(200)

    let prevHtml = await res.text()
    let prev$ = cheerio.load(prevHtml)

    await expect(async () => {
      const curRes = await fetch(next.url + '/fetch-no-cache')
      expect(curRes.status).toBe(200)

      const curHtml = await curRes.text()
      const cur$ = cheerio.load(curHtml)

      try {
        expect(cur$('#data-no-cache').text()).not.toBe(prev$('#data-no-cache').text())
        expect(cur$('#data-force-cache').text()).toBe(prev$('#data-force-cache').text())
        expect(cur$('#data-revalidate-cache').text()).toBe(prev$('#data-revalidate-cache').text())
        expect(cur$('#data-revalidate-and-fetch-cache').text()).toBe(
          prev$('#data-revalidate-and-fetch-cache').text()
        )
        expect(cur$('#data-auto-cache').text()).not.toBe(prev$('#data-auto-cache').text())
      } finally {
        prevHtml = curHtml
        prev$ = cur$
      }
    }).toPass({ timeout: 30_000, intervals: [1_000] })
  })
}

export function registerDynamicRenderingTests({ next, isNextDev }: AppStaticContext) {
  test('should not throw Dynamic Server Usage error when using generateStaticParams with draftMode', async ({
    browser,
  }) => {
    await openPage(browser, next, '/ssg-draft-mode')

    const content = await textOf(browser, '#draft-mode')

    expect(content).toBe('{"isEnabled":false}')
  })

  test('should force SSR correctly for headers usage', async () => {
    const res = await fetch(next.url + '/force-static', {
      headers: {
        Cookie: 'myCookie=cookieValue',
        another: 'header',
      },
    })
    expect(res.status).toBe(200)

    const html = await res.text()
    const $ = cheerio.load(html)

    expect(JSON.parse($('#headers').text())).toEqual(expect.arrayContaining(['cookie', 'another']))
    expect(JSON.parse($('#cookies').text())).toEqual([
      {
        name: 'myCookie',
        value: 'cookieValue',
      },
    ])

    const firstTime = $('#now').text()

    if (!isNextDev) {
      const res2 = await fetch(next.url + '/force-static')
      expect(res2.status).toBe(200)

      const $2 = cheerio.load(await res2.text())
      expect(firstTime).not.toBe($2('#now').text())
    }
  })

  test('should allow dynamic routes to access cookies', async () => {
    for (const slug of ['books', 'frameworks']) {
      for (let i = 0; i < 2; i++) {
        let $ = await render$(next, `/force-dynamic-prerender/${slug}`, {
          headers: { cookie: 'session=value' },
        })

        expect($('#slug').text()).toBe(slug)
        expect($('#cookie-result').text()).toBe('has cookie')

        $ = await render$(next, `/force-dynamic-prerender/${slug}`)

        expect($('#slug').text()).toBe(slug)
        expect($('#cookie-result').text()).toBe('no cookie')
      }
    }
  })

  test('should not error with generateStaticParams and dynamic data', async () => {
    const res = await fetch(next.url + '/gen-params-dynamic/one')
    const html = await res.text()
    expect(res.status).toBe(200)
    expect(html).toContain('gen-params-dynamic/[slug]')
    expect(html).toContain('one')

    const data = cheerio.load(html)('#data').text()

    for (let i = 0; i < 5; i++) {
      const res2 = await fetch(next.url + '/gen-params-dynamic/one')
      expect(res2.status).toBe(200)
      expect(
        cheerio
          .load(await res2.text())('#data')
          .text()
      ).not.toBe(data)
    }
  })

  test('should not error with force-dynamic and catch-all routes', async () => {
    // Regression test for https://github.com/vercel/next.js/issues/45603
    const res = await fetch(next.url + '/force-dynamic-catch-all/slug/a')
    const html = await res.text()
    expect(res.status).toBe(200)
    expect(html).toContain('Dynamic catch-all route')
  })

  test('should not error with generateStaticParams and authed data on revalidate', async () => {
    const res = await fetch(next.url + '/gen-params-dynamic-revalidate/one')
    const html = await res.text()
    expect(res.status).toBe(200)
    expect(html).toContain('gen-params-dynamic/[slug]')
    expect(html).toContain('one')
    const initData = cheerio.load(html)('#data').text()

    await expect(async () => {
      const res2 = await fetch(next.url + '/gen-params-dynamic-revalidate/one')

      expect(res2.status).toBe(200)

      const $ = cheerio.load(await res2.text())
      expect($('#data').text()).toBeTruthy()
      expect($('#data').text()).not.toBe(initData)
    }).toPass({ timeout: 30_000, intervals: [1_000] })
  })

  if (!process.env.CUSTOM_CACHE_HANDLER) {
    test('should not filter out catch-all params with repeated segments in generateStaticParams', async () => {
      const res1 = await fetch(next.url + '/gen-params-catch-all-unique/foo/foo')
      expect(res1.status).toBe(200)
      const res2 = await fetch(next.url + '/gen-params-catch-all-unique/foo/bar')
      expect(res2.status).toBe(200)
    })

    test('should honor dynamic = "force-static" correctly', async () => {
      const res = await fetch(next.url + '/force-static/first')
      expect(res.status).toBe(200)

      const html = await res.text()
      const $ = cheerio.load(html)

      expect(JSON.parse($('#params').text())).toEqual({ slug: 'first' })
      expect(JSON.parse($('#headers').text())).toEqual([])
      expect(JSON.parse($('#cookies').text())).toEqual([])

      const firstTime = $('#now').text()

      if (!isNextDev) {
        const res2 = await fetch(next.url + '/force-static/first')
        expect(res2.status).toBe(200)

        const $2 = cheerio.load(await res2.text())
        expect(firstTime).toBe($2('#now').text())
      }
    })

    test('should honor dynamic = "force-static" correctly (lazy)', async () => {
      const res = await fetch(next.url + '/force-static/random')
      expect(res.status).toBe(200)

      const html = await res.text()
      const $ = cheerio.load(html)

      expect(JSON.parse($('#params').text())).toEqual({ slug: 'random' })
      expect(JSON.parse($('#headers').text())).toEqual([])
      expect(JSON.parse($('#cookies').text())).toEqual([])

      const firstTime = $('#now').text()

      if (!isNextDev) {
        const res2 = await fetch(next.url + '/force-static/random')
        expect(res2.status).toBe(200)

        const $2 = cheerio.load(await res2.text())
        expect(firstTime).toBe($2('#now').text())
      }
    })
  }
}
