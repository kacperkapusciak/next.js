// The body of test/e2e/app-dir/app-static/app-static.test.ts, for its variants.
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { stripVTControlCharacters } from 'node:util'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate, gate } from '../../../../support/gate.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot } from '../../../../support/overlay.ts'
import {
  registerCacheApiTests,
  registerConfigRevalidationTests,
  registerDynamicRenderingTests,
  registerFetchCacheTests,
  registerFetchPolicyTests,
  registerPagesCacheTests,
  registerRoutingTests,
  registerStreamingTests,
  registerTagRevalidationTests,
  render$,
  setupAppStatic,
  textOf,
} from './app-static.util.ts'

const getCacheHeader = (res: Response) =>
  // favor generic header
  res.headers.get('x-nextjs-cache') || res.headers.get('x-vercel-cache')

const normalizeRegEx = (source: string) => new RegExp(source).source.replace(/\^\//g, '^\\/')

export function registerAppStaticTests(source: string) {
  test.describe('app-dir static/dynamic handling', () => {
    const context = setupAppStatic(source)
    const { next, isNextDev, isNextStart, isNextDeploy, isTurbopack } = context

    // The custom handler has a combined dev shard for fetch policy and dynamic rendering.
    const splitDev =
      isNextDev && !isTurbopack && (!context.isRspack || !!process.env.CUSTOM_CACHE_HANDLER)

    let prerenderManifest: any
    let buildCliOutputIndex = 0

    test.beforeAll(async () => {
      if (isNextStart) {
        prerenderManifest = JSON.parse(
          await next.call<string>('readFile', '.next/prerender-manifest.json')
        )
        buildCliOutputIndex = (await next.get<string>('cliOutput')).length
      }
    })

    if (!process.env.__NEXT_CACHE_COMPONENTS) {
      test('should respond correctly for dynamic route with dynamicParams false in layout', async () => {
        const res = await fetch(next.url + '/partial-params-false/en/another')
        expect(res.status).toBe(200)
      })

      test('should respond correctly for partially dynamic route with dynamicParams false in layout', async () => {
        const res = await fetch(next.url + '/partial-params-false/en/static')
        expect(res.status).toBe(200)
      })
    }

    test('should use auto no cache when no fetch config', async () => {
      const res = await fetch(next.url + '/no-config-fetch')
      expect(res.status).toBe(200)

      const html = await res.text()
      const $ = cheerio.load(html)
      const data = $('#data').text()

      expect(data).toBeTruthy()

      const res2 = await fetch(next.url + '/no-config-fetch')
      const html2 = await res2.text()
      const data2 = cheerio.load(html2)('#data').text()

      if (isNextDev) {
        expect(data).not.toBe(data2)
        // custom cache handler is in memory only
      } else if (!process.env.CUSTOM_CACHE_HANDLER) {
        const pageCache = getCacheHeader(res)

        expect(pageCache).toBeTruthy()
        expect(pageCache).not.toBe('MISS')
        expect(data).toBe(data2)
      }
    })

    test('should correctly handle "default" cache statuses', async () => {
      const res = await fetch(next.url + '/default-config-fetch')
      expect(res.status).toBe(200)

      const html = await res.text()
      const $ = cheerio.load(html)
      const data = $('#data').text()

      expect(data).toBeTruthy()

      const res2 = await fetch(next.url + '/default-config-fetch')
      const html2 = await res2.text()
      const data2 = cheerio.load(html2)('#data').text()

      if (isNextDev) {
        expect(data).not.toBe(data2)
      } else if (!process.env.CUSTOM_CACHE_HANDLER) {
        // "default" cache does not impact ISR handling on a page, similar to the above test
        // case for no fetch config
        const pageCache = getCacheHeader(res)

        expect(pageCache).toBeTruthy()
        expect(pageCache).not.toBe('MISS')
        expect(data).toBe(data2)
      }

      // route handlers should not automatically cache fetches with "default" cache
      const routeRes = await fetch(next.url + '/default-config-fetch/api')
      const initialRouteData = (await routeRes.json()).data

      const nextRes = await fetch(next.url + '/default-config-fetch/api')
      const newRouteData = (await nextRes.json()).data

      expect(initialRouteData).not.toEqual(newRouteData)
    })

    test('should still cache even though the W3C trace context headers `traceparent` and `tracestate` were different', async () => {
      const res = await fetch(next.url + '/strip-w3c-trace-context-headers')
      expect(res.status).toBe(200)

      const html = await res.text()
      const $ = cheerio.load(html)

      const traceparent1 = $('#traceparent1').text()
      const traceparent2 = $('#traceparent2').text()
      const tracestate1 = $('#tracestate1').text()
      const tracestate2 = $('#tracestate2').text()
      expect(traceparent1).toBeTruthy()
      expect(traceparent1).toBe(traceparent2)
      expect(tracestate1).toBeTruthy()
      expect(tracestate1).toBe(tracestate2)

      const echoedHeaders = JSON.parse($('#echoedHeaders').text())
      expect(echoedHeaders.headers.traceparent).toEqual('A')
      expect(echoedHeaders.headers.tracestate).toEqual('A')
    })

    // Runtime logs aren't queryable in deploy mode
    if (!isNextDeploy) {
      test('should warn for too many cache tags', async () => {
        const res = await fetch(next.url + '/too-many-cache-tags')
        expect(res.status).toBe(200)
        await expect(async () => {
          expect(await next.get<string>('cliOutput')).toContain('exceeded max tag count for')
          expect(await next.get<string>('cliOutput')).toContain('tag-129')
        }).toPass({ timeout: 3_000, intervals: [500] })
      })
    }

    if (isNextDeploy) {
      test.describe('new tags have been specified on subsequent fetch', () => {
        test('should not fetch from memory cache', async () => {
          const res1 = await fetch(next.url + '/specify-new-tags/one-tag')
          expect(res1.status).toBe(200)

          const res2 = await fetch(next.url + '/specify-new-tags/two-tags')
          expect(res2.status).toBe(200)

          const html1 = await res1.text()
          const html2 = await res2.text()
          const $1 = cheerio.load(html1)
          const $2 = cheerio.load(html2)

          const data1 = $1('#page-data').text()
          const data2 = $2('#page-data').text()
          expect(data1).not.toBe(data2)
        })

        test('should not fetch from memory cache after revalidateTag is used', async () => {
          const res1 = await fetch(next.url + '/specify-new-tags/one-tag')
          expect(res1.status).toBe(200)

          const revalidateRes = await fetch(
            next.url + '/api/revalidate-tag-node?tag=app-static:thankyounext'
          )
          expect((await revalidateRes.json()).revalidated).toBe(true)

          const res2 = await fetch(next.url + '/specify-new-tags/two-tags')
          expect(res2.status).toBe(200)

          const html1 = await res1.text()
          const html2 = await res2.text()
          const $1 = cheerio.load(html1)
          const $2 = cheerio.load(html2)

          const data1 = $1('#page-data').text()
          const data2 = $2('#page-data').text()
          expect(data1).not.toBe(data2)
        })
      })
    }

    if (isNextStart) {
      test('should propagate unstable_cache tags correctly', async () => {
        const meta = JSON.parse(
          await next.call<string>(
            'readFile',
            '.next/server/app/variable-revalidate/revalidate-360-isr.meta'
          )
        )
        expect(meta.headers['x-next-cache-tags']).toContain('unstable_cache_tag1')
      })

      test('should infer a fetchCache of force-no-store when force-dynamic is used', async () => {
        const $ = await render$(next, '/force-dynamic-fetch-cache/no-fetch-cache')
        const initData = $('#data').text()
        await expect(async () => {
          const $2 = await render$(next, '/force-dynamic-fetch-cache/no-fetch-cache')
          expect($2('#data').text()).toBeTruthy()
          expect($2('#data').text()).not.toBe(initData)
        }).toPass({ timeout: 3_000, intervals: [500] })

        // Check route handlers as well
        const initFetchData = await (
          await fetch(next.url + '/force-dynamic-fetch-cache/no-fetch-cache/route')
        ).json()

        await expect(async () => {
          const newFetchData = await (
            await fetch(next.url + '/force-dynamic-fetch-cache/no-fetch-cache/route')
          ).json()
          expect(newFetchData).toBeTruthy()
          expect(newFetchData).not.toEqual(initFetchData)
        }).toPass({ timeout: 3_000, intervals: [500] })
      })

      test('should infer a fetch cache of "force-cache" when force-dynamic is used on a fetch with revalidate', async () => {
        let currentData = ''
        await expect(async () => {
          const $ = await render$(next, '/force-dynamic-fetch-cache/revalidate')
          const initialData = $('#data').text()
          expect($('#data').text()).toBeTruthy()

          const $2 = await render$(next, '/force-dynamic-fetch-cache/revalidate')
          currentData = $2('#data').text()
          expect(currentData).toBeTruthy()
          expect(currentData).toBe(initialData)
        }).toPass({ timeout: 3_000, intervals: [500] })

        await expect(async () => {
          const $3 = await render$(next, '/force-dynamic-fetch-cache/revalidate')
          const finalValue = $3('#data').text()
          expect(finalValue).toBeTruthy()
          expect(finalValue).not.toBe(currentData)
        }).toPass({ timeout: 10_000, intervals: [500] })
      })

      test('force-dynamic should supercede a "default" cache value', async () => {
        const $ = await render$(next, '/force-dynamic-fetch-cache/default-cache')
        const initData = $('#data').text()
        await expect(async () => {
          const $2 = await render$(next, '/force-dynamic-fetch-cache/default-cache')
          expect($2('#data').text()).toBeTruthy()
          expect($2('#data').text()).not.toBe(initData)
        }).toPass({ timeout: 3_000, intervals: [500] })

        // Check route handlers as well
        const initFetchData = await (
          await fetch(next.url + '/force-dynamic-fetch-cache/default-cache/route')
        ).json()

        await expect(async () => {
          const newFetchData = await (
            await fetch(next.url + '/force-dynamic-fetch-cache/default-cache/route')
          ).json()
          expect(newFetchData).toBeTruthy()
          expect(newFetchData).not.toEqual(initFetchData)
        }).toPass({ timeout: 3_000, intervals: [500] })
      })

      test('fetchCache config should supercede dynamic config when force-dynamic is used', async () => {
        const $ = await render$(next, '/force-dynamic-fetch-cache/with-fetch-cache')
        const initData = $('#data').text()
        await expect(async () => {
          const $2 = await render$(next, '/force-dynamic-fetch-cache/with-fetch-cache')
          expect($2('#data').text()).toBeTruthy()
          expect($2('#data').text()).toBe(initData)
        }).toPass({ timeout: 3_000, intervals: [500] })

        // Check route handlers as well
        const initFetchData = await (
          await fetch(next.url + '/force-dynamic-fetch-cache/with-fetch-cache/route')
        ).json()

        await expect(async () => {
          const newFetchData = await (
            await fetch(next.url + '/force-dynamic-fetch-cache/with-fetch-cache/route')
          ).json()
          expect(newFetchData).toBeTruthy()
          expect(newFetchData).toEqual(initFetchData)
        }).toPass({ timeout: 3_000, intervals: [500] })
      })

      test('fetch `cache` should supercede dynamic config when force-dynamic is used', async () => {
        const $ = await render$(next, '/force-dynamic-fetch-cache/force-cache')
        const initData = $('#data').text()
        await expect(async () => {
          const $2 = await render$(next, '/force-dynamic-fetch-cache/force-cache')
          expect($2('#data').text()).toBeTruthy()
          expect($2('#data').text()).toBe(initData)
        }).toPass({ timeout: 3_000, intervals: [500] })

        // Check route handlers as well
        const initFetchData = await (
          await fetch(next.url + '/force-dynamic-fetch-cache/force-cache/route')
        ).json()

        await expect(async () => {
          const newFetchData = await (
            await fetch(next.url + '/force-dynamic-fetch-cache/force-cache/route')
          ).json()
          expect(newFetchData).toBeTruthy()
          expect(newFetchData).toEqual(initFetchData)
        }).toPass({ timeout: 3_000, intervals: [500] })
      })

      if (!process.env.CUSTOM_CACHE_HANDLER) {
        test('should honor force-static with fetch cache: no-store correctly', async () => {
          const res = await fetch(next.url + '/force-static-fetch-no-store')
          expect(res.status).toBe(200)
          expect(res.headers.get('x-nextjs-cache')?.toLowerCase()).toBe('hit')
        })
      }
    }

    test('should correctly include headers instance in cache key', async () => {
      const res = await fetch(next.url + '/variable-revalidate/headers-instance')
      expect(res.status).toBe(200)

      const html = await res.text()
      const $ = cheerio.load(html)

      const data1 = $('#page-data').text()
      const data2 = $('#page-data2').text()
      expect(data1).not.toBe(data2)

      expect(data1).toBeTruthy()
      expect(data2).toBeTruthy()
    })

    test.each([
      {
        path: '/react-fetch-deduping-node',
      },
      {
        path: '/react-fetch-deduping-edge',
      },
    ])(
      'should correctly de-dupe fetch without next cache $path',
      { skip: 'skipped in the source' },
      async ({ path }) => {
        for (let i = 0; i < 5; i++) {
          const res = await fetch(next.url + path, {
            redirect: 'manual',
          })

          expect(res.status).toBe(200)
          const html = await res.text()
          const $ = cheerio.load(html)

          const data1 = $('#data-1').text()
          const data2 = $('#data-2').text()

          expect(data1).toBeTruthy()
          expect(data1).toBe(data2)

          await setTimeout(250)
        }
      }
    )

    if (!splitDev) {
      registerPagesCacheTests(context)
    }

    test('should not have cache tags header for non-minimal mode', async () => {
      for (const path of [
        '/ssr-forced',
        '/ssr-forced',
        '/variable-revalidate/revalidate-3',
        '/variable-revalidate/revalidate-360',
        '/variable-revalidate/revalidate-360-isr',
      ]) {
        const res = await fetch(next.url + path, {
          redirect: 'manual',
        })
        expect(res.status).toBe(200)
        expect(res.headers.get('x-next-cache-tags')).toBeFalsy()
      }
    })

    if (isNextDev) {
      test('should error correctly for invalid params from generateStaticParams', async () => {
        await next.patchFile(
          'app/invalid/[slug]/page.js',
          `
          export function generateStaticParams() {
            return [{slug: { invalid: true }}]
          }
        `
        )

        // The page may take a moment to compile, so try it a few times.
        await expect(async () => {
          const response = await fetch(next.url + '/invalid/first')
          expect(await response.text()).toMatch(
            /A required parameter \(slug\) was not provided as a string received object/
          )
        }).toPass({ timeout: 30_000, intervals: [1_000] })

        await next.call('deleteFile', 'app/invalid/[slug]/page.js')
      })

      test('should correctly handle multi-level generateStaticParams when some levels are missing', async ({
        browser,
      }) => {
        await openPage(browser, next, '/flight/foo/bar')
        const v = ~~(Math.random() * 1000)
        await browser.evaluate(`document.cookie = "test-cookie=${v}"`)
        await browser.locator('button').first().click({ timeout: 5_000 })
        await expect(async () => {
          expect(await textOf(browser, 'h1')).toBe(v.toString())
        }).toPass({ timeout: 30_000, intervals: [1_000] })
      })
    }

    test('should correctly skip caching POST fetch for POST handler', async () => {
      const res = await fetch(next.url + '/route-handler/post', {
        method: 'POST',
      })
      expect(res.status).toBe(200)

      const data = await res.json()
      expect(data).toBeTruthy()

      for (let i = 0; i < 5; i++) {
        const res2 = await fetch(next.url + '/route-handler/post', {
          method: 'POST',
        })
        expect(res2.status).toBe(200)
        const newData = await res2.json()
        expect(newData).toBeTruthy()
        expect(newData).not.toEqual(data)
      }
    })

    if (!isNextDev && !process.env.CUSTOM_CACHE_HANDLER) {
      // TODO: Temporarily disabling this test for Turbopack. The test is failing
      // quite often (see https://app.datadoghq.com/ci/test-runs?query=test_level%3Atest%20env%3Aci%20%40git.repository.id%3Agithub.com%2Fvercel%2Fnext.js%20%40test.service%3Anextjs%20%40test.status%3Afail%20%40test.name%3A%22app-dir%20static%2Fdynamic%20handling%20should%20properly%20revalidate%20a%20route%20handler%20that%20triggers%20dynamic%20usage%20with%20force-static%22&agg_m=count&agg_m_source=base&agg_t=count&currentTab=overview&eventStack=&fromUser=false&index=citest&start=1720993078523&end=1728769078523&paused=false).
      // Since this is also reproducible when manually recreating the scenario, it
      // might actually be a bug with ISR, which needs to be investigated.
      if (!isTurbopack) {
        test('should properly revalidate a route handler that triggers dynamic usage with force-static', async () => {
          // wait for the revalidation period
          let res = await fetch(next.url + '/route-handler/no-store-force-static')

          let data = await res.json()
          // grab the initial timestamp
          const initialTimestamp = data.now

          // confirm its cached still
          res = await fetch(next.url + '/route-handler/no-store-force-static')

          data = await res.json()

          expect(data.now).toBe(initialTimestamp)

          // verify fresh data after revalidation
          await expect(async () => {
            res = await fetch(next.url + '/route-handler/no-store-force-static')
            data = await res.json()

            expect(data.now).not.toBe(initialTimestamp)
          }).toPass({ timeout: 10_000, intervals: [500] })
        })
      }
    }

    if (!process.env.CUSTOM_CACHE_HANDLER && !splitDev) {
      registerTagRevalidationTests(context)
    }

    // On-Demand Revalidate has not effect in dev since app routes
    // aren't considered static until prerendering
    if (!isNextDev && !process.env.CUSTOM_CACHE_HANDLER) {
      test('should not revalidate / when revalidate is not used', async () => {
        let prevData

        for (let i = 0; i < 5; i++) {
          const res = await fetch(next.url + '/')
          const html = await res.text()
          const $ = cheerio.load(html)
          const data = $('#page-data').text()

          expect(res.status).toBe(200)

          if (prevData) {
            expect(prevData).toBe(data)
          }
          prevData = data
          await setTimeout(500)
        }

        if (isNextStart) {
          expect(
            (await next.get<string>('cliOutput')).substring(buildCliOutputIndex)
          ).not.toContain('rendering index')
        }
      })

      if (isNextDeploy) {
        // Deploy fixtures share one Vercel project, and revalidation is
        // project-scoped: another suite revalidating `/` purges this
        // deployment's `/` as well, so the test above can observe foreign
        // purges. Assert persistence on a suite-unique route too, which no
        // other suite's revalidation targets.
        test('should not revalidate suite-unique routes when revalidate is not used', async () => {
          let prevData

          for (let i = 0; i < 5; i++) {
            const res = await fetch(next.url + '/variable-revalidate/revalidate-360')
            const html = await res.text()
            const $ = cheerio.load(html)
            const data = $('#page-data').text()

            expect(res.status).toBe(200)

            if (prevData) {
              expect(prevData).toBe(data)
            }
            prevData = data
            await setTimeout(500)
          }
        })
      }

      test.each([
        {
          type: 'edge route handler',
          revalidateApi: '/api/revalidate-path-edge',
        },
        {
          type: 'node route handler',
          revalidateApi: '/api/revalidate-path-node',
        },
      ])('it should revalidate correctly with $type', async ({ revalidateApi }) => {
        const initRes = await fetch(next.url + '/variable-revalidate/revalidate-360-isr')
        const html = await initRes.text()
        const $ = cheerio.load(html)
        const initLayoutData = $('#layout-data').text()
        const initPageData = $('#page-data').text()

        expect(initLayoutData).toBeTruthy()
        expect(initPageData).toBeTruthy()

        await expect(async () => {
          const revalidateRes = await fetch(
            next.url + `${revalidateApi}?path=/variable-revalidate/revalidate-360-isr`
          )
          expect((await revalidateRes.json()).revalidated).toBe(true)

          const newRes = await fetch(next.url + '/variable-revalidate/revalidate-360-isr')
          const newHtml = await newRes.text()
          const new$ = cheerio.load(newHtml)
          const newLayoutData = new$('#layout-data').text()
          const newPageData = new$('#page-data').text()

          expect(newLayoutData).toBeTruthy()
          expect(newPageData).toBeTruthy()
          expect(newLayoutData).not.toBe(initLayoutData)
          expect(newPageData).not.toBe(initPageData)
        }).toPass({ timeout: 30_000, intervals: [1_000] })
      })
    }

    // On-Demand Revalidate has not effect in dev
    if (!isNextDev && !process.env.CUSTOM_CACHE_HANDLER) {
      test('should revalidate all fetches during on-demand revalidate', async () => {
        const initRes = await fetch(next.url + '/variable-revalidate/revalidate-360-isr')
        const html = await initRes.text()
        const $ = cheerio.load(html)
        const initLayoutData = $('#layout-data').text()
        const initPageData = $('#page-data').text()

        expect(initLayoutData).toBeTruthy()
        expect(initPageData).toBeTruthy()

        await expect(async () => {
          const revalidateRes = await fetch(
            next.url + '/api/revalidate-path-node?path=/variable-revalidate/revalidate-360-isr'
          )
          expect((await revalidateRes.json()).revalidated).toBe(true)

          const newRes = await fetch(next.url + '/variable-revalidate/revalidate-360-isr')
          const newHtml = await newRes.text()
          const new$ = cheerio.load(newHtml)
          const newLayoutData = new$('#layout-data').text()
          const newPageData = new$('#page-data').text()

          expect(newLayoutData).toBeTruthy()
          expect(newPageData).toBeTruthy()
          expect(newLayoutData).not.toBe(initLayoutData)
          expect(newPageData).not.toBe(initPageData)
        }).toPass({ timeout: 30_000, intervals: [1_000] })
      })
    }

    test('should correctly handle fetchCache = "force-no-store"', async () => {
      const initRes = await fetch(next.url + '/force-no-store')
      const html = await initRes.text()
      const $ = cheerio.load(html)
      const initPageData = $('#page-data').text()
      expect(initPageData).toBeTruthy()

      const newRes = await fetch(next.url + '/force-no-store')
      const newHtml = await newRes.text()
      const new$ = cheerio.load(newHtml)
      const newPageData = new$('#page-data').text()

      expect(newPageData).toBeTruthy()
      expect(newPageData).not.toBe(initPageData)
    })

    if (!process.env.CUSTOM_CACHE_HANDLER && !splitDev) {
      registerConfigRevalidationTests(context)
    }

    test('should not cache non-ok statusCode', async () => {
      await expect(async () => {
        const $ = await render$(next, '/variable-revalidate/status-code')
        const origData = JSON.parse($('#page-data').text())

        expect(origData.status).toBe(404)

        const new$ = await render$(next, '/variable-revalidate/status-code')
        const newData = JSON.parse(new$('#page-data').text())
        expect(newData.status).toBe(origData.status)
        expect(newData.text).not.toBe(origData.text)
      }).toPass({ timeout: 30_000, intervals: [1_000] })
    })

    if (isNextStart) {
      test('should not encode dynamic parameters as search parameters in RSC data', async () => {
        const data = process.env.__NEXT_CACHE_COMPONENTS
          ? await next.call<string>('readFile', '.next/server/app/blog/seb.prefetch.rsc')
          : await next.call<string>('readFile', '.next/server/app/blog/seb.rsc')

        // Page segments contain only structural identity. Search params are
        // carried separately, including in responses for dynamic routes.
        expect(data).not.toContain('__PAGE__?')
        expect(data).toContain('__PAGE__')
      })

      test('should output HTML/RSC files for static paths', async () => {
        const files = (await readdir(join(next.testDir, '.next/server/app'), { recursive: true }))
          // Manifests are output per-page in Turbopack
          .filter(
            (file) =>
              !file.endsWith('react-loadable-manifest.js') &&
              // Match html/rsc only as that is what the test is for.
              file.match(/.*\.(html|rsc)$/)
          )
          .map((file) => {
            return file.replace(
              /partial-gen-params-no-additional-([\w]{1,})\/([\w]{1,})\/([\d]{1,})/,
              'partial-gen-params-no-additional-$1/$2/RAND'
            )
          })

        const hasFullSegments: boolean = files.some((file) => file.endsWith('/_full.segment.rsc'))
        expect(hasFullSegments).toBe(await gate(next, 'cacheComponents'))
        await expectInlineSnapshot(
          files.filter((file) => !file.endsWith('/_full.segment.rsc')).sort(),
          `
       [
         "_not-found.html",
         "_not-found.rsc",
         "_not-found.segments/_head.segment.rsc",
         "_not-found.segments/_index.segment.rsc",
         "_not-found.segments/_not-found.segment.rsc",
         "_not-found.segments/_not-found/__PAGE__.segment.rsc",
         "_not-found.segments/_tree.segment.rsc",
         "articles/works.html",
         "articles/works.rsc",
         "articles/works.segments/_head.segment.rsc",
         "articles/works.segments/_index.segment.rsc",
         "articles/works.segments/_tree.segment.rsc",
         "articles/works.segments/articles.segment.rsc",
         "articles/works.segments/articles/$d$slug.segment.rsc",
         "articles/works.segments/articles/$d$slug/__PAGE__.segment.rsc",
         "blog/seb.html",
         "blog/seb.rsc",
         "blog/seb.segments/_head.segment.rsc",
         "blog/seb.segments/_index.segment.rsc",
         "blog/seb.segments/_tree.segment.rsc",
         "blog/seb.segments/blog.segment.rsc",
         "blog/seb.segments/blog/$d$author.segment.rsc",
         "blog/seb.segments/blog/$d$author/__PAGE__.segment.rsc",
         "blog/seb/second-post.html",
         "blog/seb/second-post.rsc",
         "blog/seb/second-post.segments/_head.segment.rsc",
         "blog/seb/second-post.segments/_index.segment.rsc",
         "blog/seb/second-post.segments/_tree.segment.rsc",
         "blog/seb/second-post.segments/blog.segment.rsc",
         "blog/seb/second-post.segments/blog/$d$author.segment.rsc",
         "blog/seb/second-post.segments/blog/$d$author/$d$slug.segment.rsc",
         "blog/seb/second-post.segments/blog/$d$author/$d$slug/__PAGE__.segment.rsc",
         "blog/styfle.html",
         "blog/styfle.rsc",
         "blog/styfle.segments/_head.segment.rsc",
         "blog/styfle.segments/_index.segment.rsc",
         "blog/styfle.segments/_tree.segment.rsc",
         "blog/styfle.segments/blog.segment.rsc",
         "blog/styfle.segments/blog/$d$author.segment.rsc",
         "blog/styfle.segments/blog/$d$author/__PAGE__.segment.rsc",
         "blog/styfle/first-post.html",
         "blog/styfle/first-post.rsc",
         "blog/styfle/first-post.segments/_head.segment.rsc",
         "blog/styfle/first-post.segments/_index.segment.rsc",
         "blog/styfle/first-post.segments/_tree.segment.rsc",
         "blog/styfle/first-post.segments/blog.segment.rsc",
         "blog/styfle/first-post.segments/blog/$d$author.segment.rsc",
         "blog/styfle/first-post.segments/blog/$d$author/$d$slug.segment.rsc",
         "blog/styfle/first-post.segments/blog/$d$author/$d$slug/__PAGE__.segment.rsc",
         "blog/styfle/second-post.html",
         "blog/styfle/second-post.rsc",
         "blog/styfle/second-post.segments/_head.segment.rsc",
         "blog/styfle/second-post.segments/_index.segment.rsc",
         "blog/styfle/second-post.segments/_tree.segment.rsc",
         "blog/styfle/second-post.segments/blog.segment.rsc",
         "blog/styfle/second-post.segments/blog/$d$author.segment.rsc",
         "blog/styfle/second-post.segments/blog/$d$author/$d$slug.segment.rsc",
         "blog/styfle/second-post.segments/blog/$d$author/$d$slug/__PAGE__.segment.rsc",
         "blog/tim.html",
         "blog/tim.rsc",
         "blog/tim.segments/_head.segment.rsc",
         "blog/tim.segments/_index.segment.rsc",
         "blog/tim.segments/_tree.segment.rsc",
         "blog/tim.segments/blog.segment.rsc",
         "blog/tim.segments/blog/$d$author.segment.rsc",
         "blog/tim.segments/blog/$d$author/__PAGE__.segment.rsc",
         "blog/tim/first-post.html",
         "blog/tim/first-post.rsc",
         "blog/tim/first-post.segments/_head.segment.rsc",
         "blog/tim/first-post.segments/_index.segment.rsc",
         "blog/tim/first-post.segments/_tree.segment.rsc",
         "blog/tim/first-post.segments/blog.segment.rsc",
         "blog/tim/first-post.segments/blog/$d$author.segment.rsc",
         "blog/tim/first-post.segments/blog/$d$author/$d$slug.segment.rsc",
         "blog/tim/first-post.segments/blog/$d$author/$d$slug/__PAGE__.segment.rsc",
         "default-config-fetch.html",
         "default-config-fetch.rsc",
         "default-config-fetch.segments/!KG5ldyk.segment.rsc",
         "default-config-fetch.segments/!KG5ldyk/default-config-fetch.segment.rsc",
         "default-config-fetch.segments/!KG5ldyk/default-config-fetch/__PAGE__.segment.rsc",
         "default-config-fetch.segments/_head.segment.rsc",
         "default-config-fetch.segments/_index.segment.rsc",
         "default-config-fetch.segments/_tree.segment.rsc",
         "force-cache.html",
         "force-cache.rsc",
         "force-cache.segments/_head.segment.rsc",
         "force-cache.segments/_index.segment.rsc",
         "force-cache.segments/_tree.segment.rsc",
         "force-cache.segments/force-cache.segment.rsc",
         "force-cache.segments/force-cache/__PAGE__.segment.rsc",
         "force-static-fetch-no-store.html",
         "force-static-fetch-no-store.rsc",
         "force-static-fetch-no-store.segments/_head.segment.rsc",
         "force-static-fetch-no-store.segments/_index.segment.rsc",
         "force-static-fetch-no-store.segments/_tree.segment.rsc",
         "force-static-fetch-no-store.segments/force-static-fetch-no-store.segment.rsc",
         "force-static-fetch-no-store.segments/force-static-fetch-no-store/__PAGE__.segment.rsc",
         "force-static/first.html",
         "force-static/first.rsc",
         "force-static/first.segments/_head.segment.rsc",
         "force-static/first.segments/_index.segment.rsc",
         "force-static/first.segments/_tree.segment.rsc",
         "force-static/first.segments/force-static.segment.rsc",
         "force-static/first.segments/force-static/$d$slug.segment.rsc",
         "force-static/first.segments/force-static/$d$slug/__PAGE__.segment.rsc",
         "force-static/second.html",
         "force-static/second.rsc",
         "force-static/second.segments/_head.segment.rsc",
         "force-static/second.segments/_index.segment.rsc",
         "force-static/second.segments/_tree.segment.rsc",
         "force-static/second.segments/force-static.segment.rsc",
         "force-static/second.segments/force-static/$d$slug.segment.rsc",
         "force-static/second.segments/force-static/$d$slug/__PAGE__.segment.rsc",
         "gen-params-catch-all-unique/foo/bar.html",
         "gen-params-catch-all-unique/foo/bar.rsc",
         "gen-params-catch-all-unique/foo/bar.segments/_head.segment.rsc",
         "gen-params-catch-all-unique/foo/bar.segments/_index.segment.rsc",
         "gen-params-catch-all-unique/foo/bar.segments/_tree.segment.rsc",
         "gen-params-catch-all-unique/foo/bar.segments/gen-params-catch-all-unique.segment.rsc",
         "gen-params-catch-all-unique/foo/bar.segments/gen-params-catch-all-unique/$c$slug.segment.rsc",
         "gen-params-catch-all-unique/foo/bar.segments/gen-params-catch-all-unique/$c$slug/__PAGE__.segment.rsc",
         "gen-params-catch-all-unique/foo/foo.html",
         "gen-params-catch-all-unique/foo/foo.rsc",
         "gen-params-catch-all-unique/foo/foo.segments/_head.segment.rsc",
         "gen-params-catch-all-unique/foo/foo.segments/_index.segment.rsc",
         "gen-params-catch-all-unique/foo/foo.segments/_tree.segment.rsc",
         "gen-params-catch-all-unique/foo/foo.segments/gen-params-catch-all-unique.segment.rsc",
         "gen-params-catch-all-unique/foo/foo.segments/gen-params-catch-all-unique/$c$slug.segment.rsc",
         "gen-params-catch-all-unique/foo/foo.segments/gen-params-catch-all-unique/$c$slug/__PAGE__.segment.rsc",
         "gen-params-dynamic-revalidate/one.html",
         "gen-params-dynamic-revalidate/one.rsc",
         "gen-params-dynamic-revalidate/one.segments/_head.segment.rsc",
         "gen-params-dynamic-revalidate/one.segments/_index.segment.rsc",
         "gen-params-dynamic-revalidate/one.segments/_tree.segment.rsc",
         "gen-params-dynamic-revalidate/one.segments/gen-params-dynamic-revalidate.segment.rsc",
         "gen-params-dynamic-revalidate/one.segments/gen-params-dynamic-revalidate/$d$slug.segment.rsc",
         "gen-params-dynamic-revalidate/one.segments/gen-params-dynamic-revalidate/$d$slug/__PAGE__.segment.rsc",
         "hooks/use-pathname/slug.html",
         "hooks/use-pathname/slug.rsc",
         "hooks/use-pathname/slug.segments/_head.segment.rsc",
         "hooks/use-pathname/slug.segments/_index.segment.rsc",
         "hooks/use-pathname/slug.segments/_tree.segment.rsc",
         "hooks/use-pathname/slug.segments/hooks.segment.rsc",
         "hooks/use-pathname/slug.segments/hooks/use-pathname.segment.rsc",
         "hooks/use-pathname/slug.segments/hooks/use-pathname/$d$slug.segment.rsc",
         "hooks/use-pathname/slug.segments/hooks/use-pathname/$d$slug/__PAGE__.segment.rsc",
         "hooks/use-search-params/force-static.html",
         "hooks/use-search-params/force-static.rsc",
         "hooks/use-search-params/force-static.segments/_head.segment.rsc",
         "hooks/use-search-params/force-static.segments/_index.segment.rsc",
         "hooks/use-search-params/force-static.segments/_tree.segment.rsc",
         "hooks/use-search-params/force-static.segments/hooks.segment.rsc",
         "hooks/use-search-params/force-static.segments/hooks/use-search-params.segment.rsc",
         "hooks/use-search-params/force-static.segments/hooks/use-search-params/force-static.segment.rsc",
         "hooks/use-search-params/force-static.segments/hooks/use-search-params/force-static/__PAGE__.segment.rsc",
         "hooks/use-search-params/with-suspense.html",
         "hooks/use-search-params/with-suspense.rsc",
         "hooks/use-search-params/with-suspense.segments/_head.segment.rsc",
         "hooks/use-search-params/with-suspense.segments/_index.segment.rsc",
         "hooks/use-search-params/with-suspense.segments/_tree.segment.rsc",
         "hooks/use-search-params/with-suspense.segments/hooks.segment.rsc",
         "hooks/use-search-params/with-suspense.segments/hooks/use-search-params.segment.rsc",
         "hooks/use-search-params/with-suspense.segments/hooks/use-search-params/with-suspense.segment.rsc",
         "hooks/use-search-params/with-suspense.segments/hooks/use-search-params/with-suspense/__PAGE__.segment.rsc",
         "index.html",
         "index.rsc",
         "index.segments/__PAGE__.segment.rsc",
         "index.segments/_head.segment.rsc",
         "index.segments/_index.segment.rsc",
         "index.segments/_tree.segment.rsc",
         "isr-error-handling.html",
         "isr-error-handling.rsc",
         "isr-error-handling.segments/_head.segment.rsc",
         "isr-error-handling.segments/_index.segment.rsc",
         "isr-error-handling.segments/_tree.segment.rsc",
         "isr-error-handling.segments/isr-error-handling.segment.rsc",
         "isr-error-handling.segments/isr-error-handling/__PAGE__.segment.rsc",
         "no-config-fetch.html",
         "no-config-fetch.rsc",
         "no-config-fetch.segments/!KG5ldyk.segment.rsc",
         "no-config-fetch.segments/!KG5ldyk/no-config-fetch.segment.rsc",
         "no-config-fetch.segments/!KG5ldyk/no-config-fetch/__PAGE__.segment.rsc",
         "no-config-fetch.segments/_head.segment.rsc",
         "no-config-fetch.segments/_index.segment.rsc",
         "no-config-fetch.segments/_tree.segment.rsc",
         "no-store/static.html",
         "no-store/static.rsc",
         "no-store/static.segments/_head.segment.rsc",
         "no-store/static.segments/_index.segment.rsc",
         "no-store/static.segments/_tree.segment.rsc",
         "no-store/static.segments/no-store.segment.rsc",
         "no-store/static.segments/no-store/static.segment.rsc",
         "no-store/static.segments/no-store/static/__PAGE__.segment.rsc",
         "partial-gen-params-no-additional-lang/en/RAND.html",
         "partial-gen-params-no-additional-lang/en/RAND.rsc",
         "partial-gen-params-no-additional-lang/en/RAND.segments/_head.segment.rsc",
         "partial-gen-params-no-additional-lang/en/RAND.segments/_index.segment.rsc",
         "partial-gen-params-no-additional-lang/en/RAND.segments/_tree.segment.rsc",
         "partial-gen-params-no-additional-lang/en/RAND.segments/partial-gen-params-no-additional-lang.segment.rsc",
         "partial-gen-params-no-additional-lang/en/RAND.segments/partial-gen-params-no-additional-lang/$d$lang.segment.rsc",
         "partial-gen-params-no-additional-lang/en/RAND.segments/partial-gen-params-no-additional-lang/$d$lang/$d$slug.segment.rsc",
         "partial-gen-params-no-additional-lang/en/RAND.segments/partial-gen-params-no-additional-lang/$d$lang/$d$slug/__PAGE__.segment.rsc",
         "partial-gen-params-no-additional-lang/en/first.html",
         "partial-gen-params-no-additional-lang/en/first.rsc",
         "partial-gen-params-no-additional-lang/en/first.segments/_head.segment.rsc",
         "partial-gen-params-no-additional-lang/en/first.segments/_index.segment.rsc",
         "partial-gen-params-no-additional-lang/en/first.segments/_tree.segment.rsc",
         "partial-gen-params-no-additional-lang/en/first.segments/partial-gen-params-no-additional-lang.segment.rsc",
         "partial-gen-params-no-additional-lang/en/first.segments/partial-gen-params-no-additional-lang/$d$lang.segment.rsc",
         "partial-gen-params-no-additional-lang/en/first.segments/partial-gen-params-no-additional-lang/$d$lang/$d$slug.segment.rsc",
         "partial-gen-params-no-additional-lang/en/first.segments/partial-gen-params-no-additional-lang/$d$lang/$d$slug/__PAGE__.segment.rsc",
         "partial-gen-params-no-additional-lang/en/second.html",
         "partial-gen-params-no-additional-lang/en/second.rsc",
         "partial-gen-params-no-additional-lang/en/second.segments/_head.segment.rsc",
         "partial-gen-params-no-additional-lang/en/second.segments/_index.segment.rsc",
         "partial-gen-params-no-additional-lang/en/second.segments/_tree.segment.rsc",
         "partial-gen-params-no-additional-lang/en/second.segments/partial-gen-params-no-additional-lang.segment.rsc",
         "partial-gen-params-no-additional-lang/en/second.segments/partial-gen-params-no-additional-lang/$d$lang.segment.rsc",
         "partial-gen-params-no-additional-lang/en/second.segments/partial-gen-params-no-additional-lang/$d$lang/$d$slug.segment.rsc",
         "partial-gen-params-no-additional-lang/en/second.segments/partial-gen-params-no-additional-lang/$d$lang/$d$slug/__PAGE__.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/RAND.html",
         "partial-gen-params-no-additional-lang/fr/RAND.rsc",
         "partial-gen-params-no-additional-lang/fr/RAND.segments/_head.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/RAND.segments/_index.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/RAND.segments/_tree.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/RAND.segments/partial-gen-params-no-additional-lang.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/RAND.segments/partial-gen-params-no-additional-lang/$d$lang.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/RAND.segments/partial-gen-params-no-additional-lang/$d$lang/$d$slug.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/RAND.segments/partial-gen-params-no-additional-lang/$d$lang/$d$slug/__PAGE__.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/first.html",
         "partial-gen-params-no-additional-lang/fr/first.rsc",
         "partial-gen-params-no-additional-lang/fr/first.segments/_head.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/first.segments/_index.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/first.segments/_tree.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/first.segments/partial-gen-params-no-additional-lang.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/first.segments/partial-gen-params-no-additional-lang/$d$lang.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/first.segments/partial-gen-params-no-additional-lang/$d$lang/$d$slug.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/first.segments/partial-gen-params-no-additional-lang/$d$lang/$d$slug/__PAGE__.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/second.html",
         "partial-gen-params-no-additional-lang/fr/second.rsc",
         "partial-gen-params-no-additional-lang/fr/second.segments/_head.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/second.segments/_index.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/second.segments/_tree.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/second.segments/partial-gen-params-no-additional-lang.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/second.segments/partial-gen-params-no-additional-lang/$d$lang.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/second.segments/partial-gen-params-no-additional-lang/$d$lang/$d$slug.segment.rsc",
         "partial-gen-params-no-additional-lang/fr/second.segments/partial-gen-params-no-additional-lang/$d$lang/$d$slug/__PAGE__.segment.rsc",
         "partial-gen-params-no-additional-slug/en/RAND.html",
         "partial-gen-params-no-additional-slug/en/RAND.rsc",
         "partial-gen-params-no-additional-slug/en/RAND.segments/_head.segment.rsc",
         "partial-gen-params-no-additional-slug/en/RAND.segments/_index.segment.rsc",
         "partial-gen-params-no-additional-slug/en/RAND.segments/_tree.segment.rsc",
         "partial-gen-params-no-additional-slug/en/RAND.segments/partial-gen-params-no-additional-slug.segment.rsc",
         "partial-gen-params-no-additional-slug/en/RAND.segments/partial-gen-params-no-additional-slug/$d$lang.segment.rsc",
         "partial-gen-params-no-additional-slug/en/RAND.segments/partial-gen-params-no-additional-slug/$d$lang/$d$slug.segment.rsc",
         "partial-gen-params-no-additional-slug/en/RAND.segments/partial-gen-params-no-additional-slug/$d$lang/$d$slug/__PAGE__.segment.rsc",
         "partial-gen-params-no-additional-slug/en/first.html",
         "partial-gen-params-no-additional-slug/en/first.rsc",
         "partial-gen-params-no-additional-slug/en/first.segments/_head.segment.rsc",
         "partial-gen-params-no-additional-slug/en/first.segments/_index.segment.rsc",
         "partial-gen-params-no-additional-slug/en/first.segments/_tree.segment.rsc",
         "partial-gen-params-no-additional-slug/en/first.segments/partial-gen-params-no-additional-slug.segment.rsc",
         "partial-gen-params-no-additional-slug/en/first.segments/partial-gen-params-no-additional-slug/$d$lang.segment.rsc",
         "partial-gen-params-no-additional-slug/en/first.segments/partial-gen-params-no-additional-slug/$d$lang/$d$slug.segment.rsc",
         "partial-gen-params-no-additional-slug/en/first.segments/partial-gen-params-no-additional-slug/$d$lang/$d$slug/__PAGE__.segment.rsc",
         "partial-gen-params-no-additional-slug/en/second.html",
         "partial-gen-params-no-additional-slug/en/second.rsc",
         "partial-gen-params-no-additional-slug/en/second.segments/_head.segment.rsc",
         "partial-gen-params-no-additional-slug/en/second.segments/_index.segment.rsc",
         "partial-gen-params-no-additional-slug/en/second.segments/_tree.segment.rsc",
         "partial-gen-params-no-additional-slug/en/second.segments/partial-gen-params-no-additional-slug.segment.rsc",
         "partial-gen-params-no-additional-slug/en/second.segments/partial-gen-params-no-additional-slug/$d$lang.segment.rsc",
         "partial-gen-params-no-additional-slug/en/second.segments/partial-gen-params-no-additional-slug/$d$lang/$d$slug.segment.rsc",
         "partial-gen-params-no-additional-slug/en/second.segments/partial-gen-params-no-additional-slug/$d$lang/$d$slug/__PAGE__.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/RAND.html",
         "partial-gen-params-no-additional-slug/fr/RAND.rsc",
         "partial-gen-params-no-additional-slug/fr/RAND.segments/_head.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/RAND.segments/_index.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/RAND.segments/_tree.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/RAND.segments/partial-gen-params-no-additional-slug.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/RAND.segments/partial-gen-params-no-additional-slug/$d$lang.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/RAND.segments/partial-gen-params-no-additional-slug/$d$lang/$d$slug.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/RAND.segments/partial-gen-params-no-additional-slug/$d$lang/$d$slug/__PAGE__.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/first.html",
         "partial-gen-params-no-additional-slug/fr/first.rsc",
         "partial-gen-params-no-additional-slug/fr/first.segments/_head.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/first.segments/_index.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/first.segments/_tree.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/first.segments/partial-gen-params-no-additional-slug.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/first.segments/partial-gen-params-no-additional-slug/$d$lang.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/first.segments/partial-gen-params-no-additional-slug/$d$lang/$d$slug.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/first.segments/partial-gen-params-no-additional-slug/$d$lang/$d$slug/__PAGE__.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/second.html",
         "partial-gen-params-no-additional-slug/fr/second.rsc",
         "partial-gen-params-no-additional-slug/fr/second.segments/_head.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/second.segments/_index.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/second.segments/_tree.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/second.segments/partial-gen-params-no-additional-slug.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/second.segments/partial-gen-params-no-additional-slug/$d$lang.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/second.segments/partial-gen-params-no-additional-slug/$d$lang/$d$slug.segment.rsc",
         "partial-gen-params-no-additional-slug/fr/second.segments/partial-gen-params-no-additional-slug/$d$lang/$d$slug/__PAGE__.segment.rsc",
         "partial-params-false/en/static.html",
         "partial-params-false/en/static.rsc",
         "partial-params-false/en/static.segments/_head.segment.rsc",
         "partial-params-false/en/static.segments/_index.segment.rsc",
         "partial-params-false/en/static.segments/_tree.segment.rsc",
         "partial-params-false/en/static.segments/partial-params-false.segment.rsc",
         "partial-params-false/en/static.segments/partial-params-false/$d$locale.segment.rsc",
         "partial-params-false/en/static.segments/partial-params-false/$d$locale/static.segment.rsc",
         "partial-params-false/en/static.segments/partial-params-false/$d$locale/static/__PAGE__.segment.rsc",
         "partial-params-false/fr/static.html",
         "partial-params-false/fr/static.rsc",
         "partial-params-false/fr/static.segments/_head.segment.rsc",
         "partial-params-false/fr/static.segments/_index.segment.rsc",
         "partial-params-false/fr/static.segments/_tree.segment.rsc",
         "partial-params-false/fr/static.segments/partial-params-false.segment.rsc",
         "partial-params-false/fr/static.segments/partial-params-false/$d$locale.segment.rsc",
         "partial-params-false/fr/static.segments/partial-params-false/$d$locale/static.segment.rsc",
         "partial-params-false/fr/static.segments/partial-params-false/$d$locale/static/__PAGE__.segment.rsc",
         "prerendered-not-found/first.html",
         "prerendered-not-found/first.rsc",
         "prerendered-not-found/first.segments/_head.segment.rsc",
         "prerendered-not-found/first.segments/_index.segment.rsc",
         "prerendered-not-found/first.segments/_tree.segment.rsc",
         "prerendered-not-found/first.segments/prerendered-not-found.segment.rsc",
         "prerendered-not-found/first.segments/prerendered-not-found/$d$slug.segment.rsc",
         "prerendered-not-found/first.segments/prerendered-not-found/$d$slug/__PAGE__.segment.rsc",
         "prerendered-not-found/second.html",
         "prerendered-not-found/second.rsc",
         "prerendered-not-found/second.segments/_head.segment.rsc",
         "prerendered-not-found/second.segments/_index.segment.rsc",
         "prerendered-not-found/second.segments/_tree.segment.rsc",
         "prerendered-not-found/second.segments/prerendered-not-found.segment.rsc",
         "prerendered-not-found/second.segments/prerendered-not-found/$d$slug.segment.rsc",
         "prerendered-not-found/second.segments/prerendered-not-found/$d$slug/__PAGE__.segment.rsc",
         "prerendered-not-found/segment-revalidate.html",
         "prerendered-not-found/segment-revalidate.rsc",
         "prerendered-not-found/segment-revalidate.segments/_head.segment.rsc",
         "prerendered-not-found/segment-revalidate.segments/_index.segment.rsc",
         "prerendered-not-found/segment-revalidate.segments/_tree.segment.rsc",
         "prerendered-not-found/segment-revalidate.segments/prerendered-not-found.segment.rsc",
         "prerendered-not-found/segment-revalidate.segments/prerendered-not-found/segment-revalidate.segment.rsc",
         "prerendered-not-found/segment-revalidate.segments/prerendered-not-found/segment-revalidate/__PAGE__.segment.rsc",
         "ssg-draft-mode.html",
         "ssg-draft-mode.rsc",
         "ssg-draft-mode.segments/_head.segment.rsc",
         "ssg-draft-mode.segments/_index.segment.rsc",
         "ssg-draft-mode.segments/_tree.segment.rsc",
         "ssg-draft-mode.segments/ssg-draft-mode.segment.rsc",
         "ssg-draft-mode.segments/ssg-draft-mode/$oc$route.segment.rsc",
         "ssg-draft-mode.segments/ssg-draft-mode/$oc$route/__PAGE__.segment.rsc",
         "ssg-draft-mode/test-2.html",
         "ssg-draft-mode/test-2.rsc",
         "ssg-draft-mode/test-2.segments/_head.segment.rsc",
         "ssg-draft-mode/test-2.segments/_index.segment.rsc",
         "ssg-draft-mode/test-2.segments/_tree.segment.rsc",
         "ssg-draft-mode/test-2.segments/ssg-draft-mode.segment.rsc",
         "ssg-draft-mode/test-2.segments/ssg-draft-mode/$oc$route.segment.rsc",
         "ssg-draft-mode/test-2.segments/ssg-draft-mode/$oc$route/__PAGE__.segment.rsc",
         "ssg-draft-mode/test.html",
         "ssg-draft-mode/test.rsc",
         "ssg-draft-mode/test.segments/_head.segment.rsc",
         "ssg-draft-mode/test.segments/_index.segment.rsc",
         "ssg-draft-mode/test.segments/_tree.segment.rsc",
         "ssg-draft-mode/test.segments/ssg-draft-mode.segment.rsc",
         "ssg-draft-mode/test.segments/ssg-draft-mode/$oc$route.segment.rsc",
         "ssg-draft-mode/test.segments/ssg-draft-mode/$oc$route/__PAGE__.segment.rsc",
         "strip-w3c-trace-context-headers.html",
         "strip-w3c-trace-context-headers.rsc",
         "strip-w3c-trace-context-headers.segments/_head.segment.rsc",
         "strip-w3c-trace-context-headers.segments/_index.segment.rsc",
         "strip-w3c-trace-context-headers.segments/_tree.segment.rsc",
         "strip-w3c-trace-context-headers.segments/strip-w3c-trace-context-headers.segment.rsc",
         "strip-w3c-trace-context-headers.segments/strip-w3c-trace-context-headers/__PAGE__.segment.rsc",
         "unstable-cache/fetch/no-cache.html",
         "unstable-cache/fetch/no-cache.rsc",
         "unstable-cache/fetch/no-cache.segments/_head.segment.rsc",
         "unstable-cache/fetch/no-cache.segments/_index.segment.rsc",
         "unstable-cache/fetch/no-cache.segments/_tree.segment.rsc",
         "unstable-cache/fetch/no-cache.segments/unstable-cache.segment.rsc",
         "unstable-cache/fetch/no-cache.segments/unstable-cache/fetch.segment.rsc",
         "unstable-cache/fetch/no-cache.segments/unstable-cache/fetch/no-cache.segment.rsc",
         "unstable-cache/fetch/no-cache.segments/unstable-cache/fetch/no-cache/__PAGE__.segment.rsc",
         "unstable-cache/fetch/no-store.html",
         "unstable-cache/fetch/no-store.rsc",
         "unstable-cache/fetch/no-store.segments/_head.segment.rsc",
         "unstable-cache/fetch/no-store.segments/_index.segment.rsc",
         "unstable-cache/fetch/no-store.segments/_tree.segment.rsc",
         "unstable-cache/fetch/no-store.segments/unstable-cache.segment.rsc",
         "unstable-cache/fetch/no-store.segments/unstable-cache/fetch.segment.rsc",
         "unstable-cache/fetch/no-store.segments/unstable-cache/fetch/no-store.segment.rsc",
         "unstable-cache/fetch/no-store.segments/unstable-cache/fetch/no-store/__PAGE__.segment.rsc",
         "update-tag-test.html",
         "update-tag-test.rsc",
         "update-tag-test.segments/_head.segment.rsc",
         "update-tag-test.segments/_index.segment.rsc",
         "update-tag-test.segments/_tree.segment.rsc",
         "update-tag-test.segments/update-tag-test.segment.rsc",
         "update-tag-test.segments/update-tag-test/__PAGE__.segment.rsc",
         "variable-config-revalidate/revalidate-3.html",
         "variable-config-revalidate/revalidate-3.rsc",
         "variable-config-revalidate/revalidate-3.segments/_head.segment.rsc",
         "variable-config-revalidate/revalidate-3.segments/_index.segment.rsc",
         "variable-config-revalidate/revalidate-3.segments/_tree.segment.rsc",
         "variable-config-revalidate/revalidate-3.segments/variable-config-revalidate.segment.rsc",
         "variable-config-revalidate/revalidate-3.segments/variable-config-revalidate/revalidate-3.segment.rsc",
         "variable-config-revalidate/revalidate-3.segments/variable-config-revalidate/revalidate-3/__PAGE__.segment.rsc",
         "variable-revalidate-stable/revalidate-3.html",
         "variable-revalidate-stable/revalidate-3.rsc",
         "variable-revalidate-stable/revalidate-3.segments/_head.segment.rsc",
         "variable-revalidate-stable/revalidate-3.segments/_index.segment.rsc",
         "variable-revalidate-stable/revalidate-3.segments/_tree.segment.rsc",
         "variable-revalidate-stable/revalidate-3.segments/variable-revalidate-stable.segment.rsc",
         "variable-revalidate-stable/revalidate-3.segments/variable-revalidate-stable/revalidate-3.segment.rsc",
         "variable-revalidate-stable/revalidate-3.segments/variable-revalidate-stable/revalidate-3/__PAGE__.segment.rsc",
         "variable-revalidate/authorization.html",
         "variable-revalidate/authorization.rsc",
         "variable-revalidate/authorization.segments/_head.segment.rsc",
         "variable-revalidate/authorization.segments/_index.segment.rsc",
         "variable-revalidate/authorization.segments/_tree.segment.rsc",
         "variable-revalidate/authorization.segments/variable-revalidate.segment.rsc",
         "variable-revalidate/authorization.segments/variable-revalidate/authorization.segment.rsc",
         "variable-revalidate/authorization.segments/variable-revalidate/authorization/__PAGE__.segment.rsc",
         "variable-revalidate/cookie.html",
         "variable-revalidate/cookie.rsc",
         "variable-revalidate/cookie.segments/_head.segment.rsc",
         "variable-revalidate/cookie.segments/_index.segment.rsc",
         "variable-revalidate/cookie.segments/_tree.segment.rsc",
         "variable-revalidate/cookie.segments/variable-revalidate.segment.rsc",
         "variable-revalidate/cookie.segments/variable-revalidate/cookie.segment.rsc",
         "variable-revalidate/cookie.segments/variable-revalidate/cookie/__PAGE__.segment.rsc",
         "variable-revalidate/encoding.html",
         "variable-revalidate/encoding.rsc",
         "variable-revalidate/encoding.segments/_head.segment.rsc",
         "variable-revalidate/encoding.segments/_index.segment.rsc",
         "variable-revalidate/encoding.segments/_tree.segment.rsc",
         "variable-revalidate/encoding.segments/variable-revalidate.segment.rsc",
         "variable-revalidate/encoding.segments/variable-revalidate/encoding.segment.rsc",
         "variable-revalidate/encoding.segments/variable-revalidate/encoding/__PAGE__.segment.rsc",
         "variable-revalidate/headers-instance.html",
         "variable-revalidate/headers-instance.rsc",
         "variable-revalidate/headers-instance.segments/_head.segment.rsc",
         "variable-revalidate/headers-instance.segments/_index.segment.rsc",
         "variable-revalidate/headers-instance.segments/_tree.segment.rsc",
         "variable-revalidate/headers-instance.segments/variable-revalidate.segment.rsc",
         "variable-revalidate/headers-instance.segments/variable-revalidate/headers-instance.segment.rsc",
         "variable-revalidate/headers-instance.segments/variable-revalidate/headers-instance/__PAGE__.segment.rsc",
         "variable-revalidate/revalidate-3.html",
         "variable-revalidate/revalidate-3.rsc",
         "variable-revalidate/revalidate-3.segments/_head.segment.rsc",
         "variable-revalidate/revalidate-3.segments/_index.segment.rsc",
         "variable-revalidate/revalidate-3.segments/_tree.segment.rsc",
         "variable-revalidate/revalidate-3.segments/variable-revalidate.segment.rsc",
         "variable-revalidate/revalidate-3.segments/variable-revalidate/revalidate-3.segment.rsc",
         "variable-revalidate/revalidate-3.segments/variable-revalidate/revalidate-3/__PAGE__.segment.rsc",
         "variable-revalidate/revalidate-360-isr.html",
         "variable-revalidate/revalidate-360-isr.rsc",
         "variable-revalidate/revalidate-360-isr.segments/_head.segment.rsc",
         "variable-revalidate/revalidate-360-isr.segments/_index.segment.rsc",
         "variable-revalidate/revalidate-360-isr.segments/_tree.segment.rsc",
         "variable-revalidate/revalidate-360-isr.segments/variable-revalidate.segment.rsc",
         "variable-revalidate/revalidate-360-isr.segments/variable-revalidate/revalidate-360-isr.segment.rsc",
         "variable-revalidate/revalidate-360-isr.segments/variable-revalidate/revalidate-360-isr/__PAGE__.segment.rsc",
       ]
      `
        )
      })

      test('should have correct prerender-manifest entries', async () => {
        const curManifest = JSON.parse(JSON.stringify(prerenderManifest))

        for (const key of Object.keys(curManifest.dynamicRoutes)) {
          const item = curManifest.dynamicRoutes[key]

          if (item.dataRouteRegex) {
            item.dataRouteRegex = normalizeRegEx(item.dataRouteRegex)
          }
          if (item.routeRegex) {
            item.routeRegex = normalizeRegEx(item.routeRegex)
          }
        }

        for (const key of Object.keys(curManifest.routes)) {
          const item = curManifest.routes[key]
          if (item.htmlSize !== undefined) {
            expect(item.htmlSize).toBeGreaterThan(0)
            delete item.htmlSize
          }

          const newKey = key.replace(
            /partial-gen-params-no-additional-([\w]{1,})\/([\w]{1,})\/([\d]{1,})/,
            'partial-gen-params-no-additional-$1/$2/RAND'
          )
          if (newKey !== key) {
            delete curManifest.routes[key]
            curManifest.routes[newKey] = {
              ...item,
              dataRoute: `${newKey}.rsc`,
            }
          }
        }

        expect(curManifest.version).toBe(4)
        await expectInlineSnapshot(
          curManifest.routes,
          `
       {
         "/": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/index.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/",
         },
         "/_not-found": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/_not-found.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "initialStatus": 404,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/_not-found",
         },
         "/api/large-data": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": null,
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialHeaders": {
             "content-type": "application/json",
             "x-next-cache-tags": "_N_T_/layout,_N_T_/api/layout,_N_T_/api/large-data/layout,_N_T_/api/large-data/route,_N_T_/api/large-data",
           },
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "route",
           "srcRoute": "/api/large-data",
         },
         "/articles/works": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/articles/works.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialRevalidateSeconds": 1,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/articles/[slug]",
         },
         "/blog/seb": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/blog/seb.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialRevalidateSeconds": 10,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/blog/[author]",
         },
         "/blog/seb/second-post": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/blog/seb/second-post.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/blog/[author]/[slug]",
         },
         "/blog/styfle": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/blog/styfle.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialRevalidateSeconds": 10,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/blog/[author]",
         },
         "/blog/styfle/first-post": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/blog/styfle/first-post.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/blog/[author]/[slug]",
         },
         "/blog/styfle/second-post": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/blog/styfle/second-post.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/blog/[author]/[slug]",
         },
         "/blog/tim": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/blog/tim.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialRevalidateSeconds": 10,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/blog/[author]",
         },
         "/blog/tim/first-post": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/blog/tim/first-post.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/blog/[author]/[slug]",
         },
         "/default-config-fetch": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/default-config-fetch.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/default-config-fetch",
         },
         "/force-cache": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/force-cache.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialRevalidateSeconds": 3,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/force-cache",
         },
         "/force-static-fetch-no-store": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/force-static-fetch-no-store.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/force-static-fetch-no-store",
         },
         "/force-static/first": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/force-static/first.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/force-static/[slug]",
         },
         "/force-static/second": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/force-static/second.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/force-static/[slug]",
         },
         "/gen-params-catch-all-unique/foo/bar": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/gen-params-catch-all-unique/foo/bar.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/gen-params-catch-all-unique/[...slug]",
         },
         "/gen-params-catch-all-unique/foo/foo": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/gen-params-catch-all-unique/foo/foo.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/gen-params-catch-all-unique/[...slug]",
         },
         "/gen-params-dynamic-revalidate/one": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/gen-params-dynamic-revalidate/one.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialRevalidateSeconds": 3,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/gen-params-dynamic-revalidate/[slug]",
         },
         "/hooks/use-pathname/slug": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/hooks/use-pathname/slug.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/hooks/use-pathname/[slug]",
         },
         "/hooks/use-search-params/force-static": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/hooks/use-search-params/force-static.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/hooks/use-search-params/force-static",
         },
         "/hooks/use-search-params/with-suspense": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/hooks/use-search-params/with-suspense.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/hooks/use-search-params/with-suspense",
         },
         "/isr-error-handling": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/isr-error-handling.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialRevalidateSeconds": 3,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/isr-error-handling",
         },
         "/no-config-fetch": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/no-config-fetch.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/no-config-fetch",
         },
         "/no-store/static": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/no-store/static.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/no-store/static",
         },
         "/partial-gen-params-no-additional-lang/en/RAND": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/partial-gen-params-no-additional-lang/en/RAND.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/partial-gen-params-no-additional-lang/[lang]/[slug]",
         },
         "/partial-gen-params-no-additional-lang/en/first": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/partial-gen-params-no-additional-lang/en/first.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/partial-gen-params-no-additional-lang/[lang]/[slug]",
         },
         "/partial-gen-params-no-additional-lang/en/second": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/partial-gen-params-no-additional-lang/en/second.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/partial-gen-params-no-additional-lang/[lang]/[slug]",
         },
         "/partial-gen-params-no-additional-lang/fr/RAND": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/partial-gen-params-no-additional-lang/fr/RAND.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/partial-gen-params-no-additional-lang/[lang]/[slug]",
         },
         "/partial-gen-params-no-additional-lang/fr/first": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/partial-gen-params-no-additional-lang/fr/first.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/partial-gen-params-no-additional-lang/[lang]/[slug]",
         },
         "/partial-gen-params-no-additional-lang/fr/second": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/partial-gen-params-no-additional-lang/fr/second.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/partial-gen-params-no-additional-lang/[lang]/[slug]",
         },
         "/partial-gen-params-no-additional-slug/en/RAND": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/partial-gen-params-no-additional-slug/en/RAND.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/partial-gen-params-no-additional-slug/[lang]/[slug]",
         },
         "/partial-gen-params-no-additional-slug/en/first": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/partial-gen-params-no-additional-slug/en/first.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/partial-gen-params-no-additional-slug/[lang]/[slug]",
         },
         "/partial-gen-params-no-additional-slug/en/second": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/partial-gen-params-no-additional-slug/en/second.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/partial-gen-params-no-additional-slug/[lang]/[slug]",
         },
         "/partial-gen-params-no-additional-slug/fr/RAND": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/partial-gen-params-no-additional-slug/fr/RAND.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/partial-gen-params-no-additional-slug/[lang]/[slug]",
         },
         "/partial-gen-params-no-additional-slug/fr/first": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/partial-gen-params-no-additional-slug/fr/first.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/partial-gen-params-no-additional-slug/[lang]/[slug]",
         },
         "/partial-gen-params-no-additional-slug/fr/second": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/partial-gen-params-no-additional-slug/fr/second.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/partial-gen-params-no-additional-slug/[lang]/[slug]",
         },
         "/partial-params-false/en/static": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/partial-params-false/en/static.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/partial-params-false/[locale]/static",
         },
         "/partial-params-false/fr/static": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/partial-params-false/fr/static.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/partial-params-false/[locale]/static",
         },
         "/prerendered-not-found/first": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/prerendered-not-found/first.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/prerendered-not-found/[slug]",
         },
         "/prerendered-not-found/second": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/prerendered-not-found/second.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/prerendered-not-found/[slug]",
         },
         "/prerendered-not-found/segment-revalidate": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/prerendered-not-found/segment-revalidate.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialRevalidateSeconds": 3,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/prerendered-not-found/segment-revalidate",
         },
         "/route-handler/no-store-force-static": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": null,
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialHeaders": {
             "content-type": "application/json",
             "x-next-cache-tags": "_N_T_/layout,_N_T_/route-handler/layout,_N_T_/route-handler/no-store-force-static/layout,_N_T_/route-handler/no-store-force-static/route,_N_T_/route-handler/no-store-force-static",
           },
           "initialRevalidateSeconds": 3,
           "response": "complete",
           "routeType": "route",
           "srcRoute": "/route-handler/no-store-force-static",
         },
         "/route-handler/revalidate-360-isr": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": null,
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialHeaders": {
             "content-type": "application/json",
             "x-next-cache-tags": "_N_T_/layout,_N_T_/route-handler/layout,_N_T_/route-handler/revalidate-360-isr/layout,_N_T_/route-handler/revalidate-360-isr/route,_N_T_/route-handler/revalidate-360-isr,app-static:thankyounext",
           },
           "initialRevalidateSeconds": 10,
           "response": "complete",
           "routeType": "route",
           "srcRoute": "/route-handler/revalidate-360-isr",
         },
         "/route-handler/static-cookies": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": null,
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialHeaders": {
             "set-cookie": "theme=light; Path=/,my_company=ACME; Path=/",
             "x-next-cache-tags": "_N_T_/layout,_N_T_/route-handler/layout,_N_T_/route-handler/static-cookies/layout,_N_T_/route-handler/static-cookies/route,_N_T_/route-handler/static-cookies",
           },
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "route",
           "srcRoute": "/route-handler/static-cookies",
         },
         "/ssg-draft-mode": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/ssg-draft-mode.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/ssg-draft-mode/[[...route]]",
         },
         "/ssg-draft-mode/test": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/ssg-draft-mode/test.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/ssg-draft-mode/[[...route]]",
         },
         "/ssg-draft-mode/test-2": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/ssg-draft-mode/test-2.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/ssg-draft-mode/[[...route]]",
         },
         "/strip-w3c-trace-context-headers": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/strip-w3c-trace-context-headers.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialRevalidateSeconds": 50,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/strip-w3c-trace-context-headers",
         },
         "/unstable-cache/fetch/no-cache": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/unstable-cache/fetch/no-cache.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/unstable-cache/fetch/no-cache",
         },
         "/unstable-cache/fetch/no-store": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/unstable-cache/fetch/no-store.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/unstable-cache/fetch/no-store",
         },
         "/update-tag-test": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/update-tag-test.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialRevalidateSeconds": false,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/update-tag-test",
         },
         "/variable-config-revalidate/revalidate-3": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/variable-config-revalidate/revalidate-3.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialRevalidateSeconds": 3,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/variable-config-revalidate/revalidate-3",
         },
         "/variable-revalidate-stable/revalidate-3": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/variable-revalidate-stable/revalidate-3.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialRevalidateSeconds": 3,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/variable-revalidate-stable/revalidate-3",
         },
         "/variable-revalidate/authorization": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/variable-revalidate/authorization.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialRevalidateSeconds": 10,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/variable-revalidate/authorization",
         },
         "/variable-revalidate/cookie": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/variable-revalidate/cookie.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialRevalidateSeconds": 3,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/variable-revalidate/cookie",
         },
         "/variable-revalidate/encoding": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/variable-revalidate/encoding.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialRevalidateSeconds": 3,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/variable-revalidate/encoding",
         },
         "/variable-revalidate/headers-instance": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/variable-revalidate/headers-instance.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialRevalidateSeconds": 10,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/variable-revalidate/headers-instance",
         },
         "/variable-revalidate/revalidate-3": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/variable-revalidate/revalidate-3.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialRevalidateSeconds": 3,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/variable-revalidate/revalidate-3",
         },
         "/variable-revalidate/revalidate-360-isr": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "static",
           "dataRoute": "/variable-revalidate/revalidate-360-isr.rsc",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "initialExpireSeconds": 31536000,
           "initialRevalidateSeconds": 10,
           "response": "complete",
           "routeType": "page",
           "srcRoute": "/variable-revalidate/revalidate-360-isr",
         },
       }
      `
        )
        await expectInlineSnapshot(
          curManifest.dynamicRoutes,
          `
       {
         "/articles/[slug]": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "blocking",
           "dataRoute": "/articles/[slug].rsc",
           "dataRouteRegex": "^\\/articles\\/([^\\/]+?)\\.rsc$",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "fallback": null,
           "fallbackRootParams": [],
           "fallbackRouteParams": [],
           "prefetchDataRoute": null,
           "response": "empty",
           "routeRegex": "^\\/articles\\/([^\\/]+?)(?:\\/)?$",
           "routeType": "page",
         },
         "/blog/[author]": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "dataRoute": "/blog/[author].rsc",
           "dataRouteRegex": "^\\/blog\\/([^\\/]+?)\\.rsc$",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "fallback": false,
           "fallbackRootParams": [],
           "fallbackRouteParams": [],
           "prefetchDataRoute": null,
           "routeRegex": "^\\/blog\\/([^\\/]+?)(?:\\/)?$",
         },
         "/blog/[author]/[slug]": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "blocking",
           "dataRoute": "/blog/[author]/[slug].rsc",
           "dataRouteRegex": "^\\/blog\\/([^\\/]+?)\\/([^\\/]+?)\\.rsc$",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "fallback": null,
           "fallbackRootParams": [],
           "fallbackRouteParams": [],
           "prefetchDataRoute": null,
           "response": "empty",
           "routeRegex": "^\\/blog\\/([^\\/]+?)\\/([^\\/]+?)(?:\\/)?$",
           "routeType": "page",
         },
         "/dynamic-error/[id]": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "blocking",
           "dataRoute": "/dynamic-error/[id].rsc",
           "dataRouteRegex": "^\\/dynamic\\-error\\/([^\\/]+?)\\.rsc$",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "fallback": null,
           "fallbackRootParams": [],
           "fallbackRouteParams": [],
           "prefetchDataRoute": null,
           "response": "empty",
           "routeRegex": "^\\/dynamic\\-error\\/([^\\/]+?)(?:\\/)?$",
           "routeType": "page",
         },
         "/force-static/[slug]": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "blocking",
           "dataRoute": "/force-static/[slug].rsc",
           "dataRouteRegex": "^\\/force\\-static\\/([^\\/]+?)\\.rsc$",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "fallback": null,
           "fallbackRootParams": [],
           "fallbackRouteParams": [],
           "prefetchDataRoute": null,
           "response": "empty",
           "routeRegex": "^\\/force\\-static\\/([^\\/]+?)(?:\\/)?$",
           "routeType": "page",
         },
         "/gen-params-catch-all-unique/[...slug]": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "dataRoute": "/gen-params-catch-all-unique/[...slug].rsc",
           "dataRouteRegex": "^\\/gen\\-params\\-catch\\-all\\-unique\\/(.+?)\\.rsc$",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "fallback": false,
           "fallbackRootParams": [],
           "fallbackRouteParams": [],
           "prefetchDataRoute": null,
           "routeRegex": "^\\/gen\\-params\\-catch\\-all\\-unique\\/(.+?)(?:\\/)?$",
         },
         "/gen-params-dynamic-revalidate/[slug]": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "blocking",
           "dataRoute": "/gen-params-dynamic-revalidate/[slug].rsc",
           "dataRouteRegex": "^\\/gen\\-params\\-dynamic\\-revalidate\\/([^\\/]+?)\\.rsc$",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "fallback": null,
           "fallbackRootParams": [],
           "fallbackRouteParams": [],
           "prefetchDataRoute": null,
           "response": "empty",
           "routeRegex": "^\\/gen\\-params\\-dynamic\\-revalidate\\/([^\\/]+?)(?:\\/)?$",
           "routeType": "page",
         },
         "/hooks/use-pathname/[slug]": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "blocking",
           "dataRoute": "/hooks/use-pathname/[slug].rsc",
           "dataRouteRegex": "^\\/hooks\\/use\\-pathname\\/([^\\/]+?)\\.rsc$",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "fallback": null,
           "fallbackRootParams": [],
           "fallbackRouteParams": [],
           "prefetchDataRoute": null,
           "response": "empty",
           "routeRegex": "^\\/hooks\\/use\\-pathname\\/([^\\/]+?)(?:\\/)?$",
           "routeType": "page",
         },
         "/partial-gen-params-no-additional-lang/[lang]/[slug]": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "dataRoute": "/partial-gen-params-no-additional-lang/[lang]/[slug].rsc",
           "dataRouteRegex": "^\\/partial\\-gen\\-params\\-no\\-additional\\-lang\\/([^\\/]+?)\\/([^\\/]+?)\\.rsc$",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "fallback": false,
           "fallbackRootParams": [],
           "fallbackRouteParams": [],
           "prefetchDataRoute": null,
           "routeRegex": "^\\/partial\\-gen\\-params\\-no\\-additional\\-lang\\/([^\\/]+?)\\/([^\\/]+?)(?:\\/)?$",
         },
         "/partial-gen-params-no-additional-slug/[lang]/[slug]": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "dataRoute": "/partial-gen-params-no-additional-slug/[lang]/[slug].rsc",
           "dataRouteRegex": "^\\/partial\\-gen\\-params\\-no\\-additional\\-slug\\/([^\\/]+?)\\/([^\\/]+?)\\.rsc$",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "fallback": false,
           "fallbackRootParams": [],
           "fallbackRouteParams": [],
           "prefetchDataRoute": null,
           "routeRegex": "^\\/partial\\-gen\\-params\\-no\\-additional\\-slug\\/([^\\/]+?)\\/([^\\/]+?)(?:\\/)?$",
         },
         "/partial-params-false/[locale]/static": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "dataRoute": "/partial-params-false/[locale]/static.rsc",
           "dataRouteRegex": "^\\/partial\\-params\\-false\\/([^\\/]+?)\\/static\\.rsc$",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "fallback": false,
           "fallbackRootParams": [],
           "fallbackRouteParams": [],
           "prefetchDataRoute": null,
           "routeRegex": "^\\/partial\\-params\\-false\\/([^\\/]+?)\\/static(?:\\/)?$",
         },
         "/prerendered-not-found/[slug]": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "blocking",
           "dataRoute": "/prerendered-not-found/[slug].rsc",
           "dataRouteRegex": "^\\/prerendered\\-not\\-found\\/([^\\/]+?)\\.rsc$",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "fallback": null,
           "fallbackRootParams": [],
           "fallbackRouteParams": [],
           "prefetchDataRoute": null,
           "response": "empty",
           "routeRegex": "^\\/prerendered\\-not\\-found\\/([^\\/]+?)(?:\\/)?$",
           "routeType": "page",
         },
         "/ssg-draft-mode/[[...route]]": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "blocking",
           "dataRoute": "/ssg-draft-mode/[[...route]].rsc",
           "dataRouteRegex": "^\\/ssg\\-draft\\-mode(?:\\/(.+?))?\\.rsc$",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "fallback": null,
           "fallbackRootParams": [],
           "fallbackRouteParams": [],
           "prefetchDataRoute": null,
           "response": "empty",
           "routeRegex": "^\\/ssg\\-draft\\-mode(?:\\/(.+?))?(?:\\/)?$",
           "routeType": "page",
         },
         "/static-to-dynamic-error-forced/[id]": {
           "allowHeader": [
             "host",
             "x-matched-path",
             "x-prerender-revalidate",
             "x-prerender-revalidate-if-generated",
             "x-next-revalidated-tags",
             "x-next-revalidate-tag-token",
           ],
           "compute": "blocking",
           "dataRoute": "/static-to-dynamic-error-forced/[id].rsc",
           "dataRouteRegex": "^\\/static\\-to\\-dynamic\\-error\\-forced\\/([^\\/]+?)\\.rsc$",
           "experimentalBypassFor": [
             {
               "key": "next-action",
               "type": "header",
             },
             {
               "key": "content-type",
               "type": "header",
               "value": "multipart/form-data;.*",
             },
           ],
           "fallback": null,
           "fallbackRootParams": [],
           "fallbackRouteParams": [],
           "prefetchDataRoute": null,
           "response": "empty",
           "routeRegex": "^\\/static\\-to\\-dynamic\\-error\\-forced\\/([^\\/]+?)(?:\\/)?$",
           "routeType": "page",
         },
       }
      `
        )
      })

      test('should output debug info for static bailouts', async () => {
        const cleanedOutput = stripVTControlCharacters(await next.get<string>('cliOutput'))

        expect(cleanedOutput).toContain(
          'Static generation failed due to dynamic usage on /force-static, reason: headers'
        )
        expect(cleanedOutput).toContain(
          'Static generation failed due to dynamic usage on /ssr-auto/cache-no-store, reason: no-store fetch'
        )
      })

      test('should log fetch metrics to the diagnostics directory', async () => {
        const fetchMetrics = JSON.parse(
          await next.call<string>('readFile', '.next/diagnostics/fetch-metrics.json')
        )

        const indexFetchMetrics = fetchMetrics['/']

        expect(indexFetchMetrics).toHaveLength(1)
        expect(indexFetchMetrics[0]).toMatchObject({
          url: 'https://next-data-api-endpoint.vercel.app/api/random?app-static-page',
          status: 200,
          cacheStatus: expect.any(String),
          start: expect.any(Number),
          end: expect.any(Number),
          cacheReason: expect.any(String),
        })

        const otherPageMetrics = fetchMetrics['/variable-revalidate/headers-instance']

        expect(otherPageMetrics).toHaveLength(4)
        expect(otherPageMetrics).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              url: 'https://next-data-api-endpoint.vercel.app/api/random?layout',
              status: 200,
              cacheStatus: expect.any(String),
              start: expect.any(Number),
              end: expect.any(Number),
              cacheReason: expect.any(String),
            }),
          ])
        )
      })

      test('should have correct cache tags for prerendered path', async () => {
        const firstMeta = await next.call<any>(
          'readJSON',
          '.next/server/app/prerendered-not-found/first.meta'
        )
        const secondMeta = await next.call<any>(
          'readJSON',
          '.next/server/app/prerendered-not-found/second.meta'
        )

        expect(firstMeta.status).toBe(404)
        expect(firstMeta.headers['x-next-cache-tags']).toBe(
          '_N_T_/layout,_N_T_/prerendered-not-found/layout,_N_T_/prerendered-not-found/[slug]/layout,_N_T_/prerendered-not-found/[slug]/page,_N_T_/prerendered-not-found/first,explicit-tag'
        )

        expect(secondMeta.status).not.toBe(404)
        expect(secondMeta.headers['x-next-cache-tags']).toBe(
          '_N_T_/layout,_N_T_/prerendered-not-found/layout,_N_T_/prerendered-not-found/[slug]/layout,_N_T_/prerendered-not-found/[slug]/page,_N_T_/prerendered-not-found/second,explicit-tag'
        )
      })

      // build cache not leveraged for custom cache handler so not seeded
      if (!process.env.CUSTOM_CACHE_HANDLER) {
        test('should correctly error and not update cache for ISR', async () => {
          await next.patchFile('app/isr-error-handling/error.txt', 'yes')

          for (let i = 0; i < 3; i++) {
            const res = await fetch(next.url + '/isr-error-handling')
            const html = await res.text()
            const $ = cheerio.load(html)
            const now = $('#now').text()

            expect(res.status).toBe(200)
            expect(now).toBeTruthy()

            // wait revalidate period
            await setTimeout(3000)
          }
          expect(await next.get<string>('cliOutput')).toContain('intentional error')
        })
      }
    }

    // Keep one deployment so these cases share a fixture and its caches.
    if (isNextDeploy) {
      registerStreamingTests(context)
    }

    if (!splitDev) {
      registerFetchPolicyTests(context)
    }

    if (isNextDev) {
      test('should bypass fetch cache with cache-control: no-cache', async () => {
        const res = await fetch(next.url + '/variable-revalidate/revalidate-3')

        expect(res.status).toBe(200)
        const html = await res.text()
        const $ = cheerio.load(html)

        const layoutData = $('#layout-data').text()
        const pageData = $('#page-data').text()

        const res2 = await fetch(next.url + '/variable-revalidate/revalidate-3', {
          headers: {
            'cache-control': 'no-cache',
          },
        })

        expect(res2.status).toBe(200)
        const html2 = await res2.text()
        const $2 = cheerio.load(html2)
        expect($2('#layout-data').text()).not.toBe(layoutData)
        expect($2('#page-data').text()).not.toBe(pageData)
      })
    } else {
      // TODO: re-implement this in a way that'll support PFPR
      if (!process.env.__NEXT_CACHE_COMPONENTS) {
        test('should not error with dynamic server usage with force-static', async () => {
          const res = await fetch(next.url + '/static-to-dynamic-error-forced/static-bailout-1')
          const outputIndex = (await next.get<string>('cliOutput')).length
          const html = await res.text()

          expect(res.status).toBe(200)
          expect(html).toContain('/static-to-dynamic-error-forced')
          expect(html).toMatch(/id:.*?static-bailout-1/)

          if (isNextStart) {
            expect(
              stripVTControlCharacters(await next.get<string>('cliOutput')).substring(outputIndex)
            ).not.toMatch(
              /Page changed from static to dynamic at runtime \/static-to-dynamic-error-forced\/static-bailout-1, reason: cookies/
            )
          }
        })
      }

      test('should produce response with url from fetch', async () => {
        const res = await fetch(next.url + '/response-url')
        expect(res.status).toBe(200)

        const html = await res.text()
        const $ = cheerio.load(html)

        expect($('#data-url-default-cache').text()).toBe(
          'https://next-data-api-endpoint.vercel.app/api/random?a1'
        )
        expect($('#data-url-no-cache').text()).toBe(
          'https://next-data-api-endpoint.vercel.app/api/random?b2'
        )
        expect($('#data-url-cached').text()).toBe(
          'https://next-data-api-endpoint.vercel.app/api/random?a1'
        )
        expect($('#data-value-default-cache').text()).toBe($('#data-value-cached').text())
      })

      if (!process.env.__NEXT_CACHE_COMPONENTS) {
        test('should properly error when dynamic = "error" page uses dynamic', async () => {
          const res = await fetch(next.url + '/dynamic-error/static-bailout-1')
          const outputIndex = (await next.get<string>('cliOutput')).length

          expect(res.status).toBe(500)

          if (isNextStart) {
            expect(
              stripVTControlCharacters(await next.get<string>('cliOutput')).substring(outputIndex)
            ).not.toMatch(
              /Page with dynamic = "error" encountered dynamic data method on \/dynamic-error\/static-bailout-1/
            )
          }
        })
      }
    }

    test('should skip cache in draft mode', async () => {
      const draftRes = await fetch(next.url + '/api/draft-mode?status=enable')
      const setCookie = draftRes.headers.get('set-cookie')
      const cookieHeader = { Cookie: setCookie?.split(';', 1)[0] ?? '' }

      expect(cookieHeader.Cookie).toBeTruthy()

      const res = await fetch(next.url + '/ssg-draft-mode/test-1', {
        headers: cookieHeader,
      })

      const html = await res.text()
      const $ = cheerio.load(html)
      const data1 = $('#data').text()

      expect(data1).toBeTruthy()
      expect(JSON.parse($('#draft-mode').text())).toEqual({ isEnabled: true })

      const res2 = await fetch(next.url + '/ssg-draft-mode/test-1', {
        headers: cookieHeader,
      })

      const html2 = await res2.text()
      const $2 = cheerio.load(html2)
      const data2 = $2('#data').text()

      expect(data2).toBeTruthy()
      expect(data1).not.toBe(data2)
      expect(JSON.parse($2('#draft-mode').text())).toEqual({ isEnabled: true })
    })

    test('should handle partial-gen-params with default dynamicParams correctly', async () => {
      const res = await fetch(next.url + '/partial-gen-params/en/first')
      expect(res.status).toBe(200)

      const html = await res.text()
      const $ = cheerio.load(html)
      const params = JSON.parse($('#params').text())

      expect(params).toEqual({ lang: 'en', slug: 'first' })
    })

    test('should handle partial-gen-params with layout dynamicParams = false correctly', async () => {
      for (const { path, status, params } of [
        // these checks don't work with custom memory only
        // cache handler
        ...(process.env.CUSTOM_CACHE_HANDLER
          ? []
          : [
              {
                path: '/partial-gen-params-no-additional-lang/en/first',
                status: 200,
                params: { lang: 'en', slug: 'first' },
              },
            ]),
        {
          path: '/partial-gen-params-no-additional-lang/de/first',
          status: 404,
          params: {},
        },
        {
          path: '/partial-gen-params-no-additional-lang/en/non-existent',
          status: 404,
          params: {},
        },
      ]) {
        const res = await fetch(next.url + path)
        expect(res.status).toBe(status)

        const html = await res.text()
        const $ = cheerio.load(html)
        const curParams = JSON.parse($('#params').text() || '{}')

        expect(curParams).toEqual(params)
      }
    })

    test('should handle partial-gen-params with page dynamicParams = false correctly', async () => {
      for (const { path, status, params } of [
        // these checks don't work with custom memory only
        // cache handler
        ...(process.env.CUSTOM_CACHE_HANDLER
          ? []
          : [
              {
                path: '/partial-gen-params-no-additional-slug/en/first',
                status: 200,
                params: { lang: 'en', slug: 'first' },
              },
            ]),
        {
          path: '/partial-gen-params-no-additional-slug/de/first',
          status: 404,
          params: {},
        },
        {
          path: '/partial-gen-params-no-additional-slug/en/non-existent',
          status: 404,
          params: {},
        },
      ]) {
        const res = await fetch(next.url + path)
        expect(res.status).toBe(status)

        const html = await res.text()
        const $ = cheerio.load(html)
        const curParams = JSON.parse($('#params').text() || '{}')

        expect(curParams).toEqual(params)
      }
    })

    // fetch cache in generateStaticParams needs fs for persistence
    // so doesn't behave as expected with custom in memory only
    // cache handler
    if (!process.env.CUSTOM_CACHE_HANDLER) {
      test('should honor fetch cache in generateStaticParams', async () => {
        const initialRes = await fetch(next.url + `/partial-gen-params-no-additional-lang/en/first`)

        expect(initialRes.status).toBe(200)

        // we can't read prerender-manifest from deployment
        if (isNextDeploy) return

        let langFetchSlug: string | undefined
        let slugFetchSlug: string | undefined

        if (isNextDev) {
          await expect(async () => {
            const matches = stripVTControlCharacters(await next.get<string>('cliOutput')).match(
              /partial-gen-params fetch ([\d]{1,})/
            )

            if (matches?.[1]) {
              langFetchSlug = matches[1]
              slugFetchSlug = langFetchSlug
            }
            expect(langFetchSlug).toBeTruthy()
          }).toPass({ timeout: 30_000, intervals: [1_000] })
        } else {
          // the fetch cache can potentially be a miss since
          // the generateStaticParams are executed parallel
          // in separate workers so parse value from
          // prerender-manifest
          const routes = Object.keys(prerenderManifest.routes)

          for (const route of routes) {
            const langSlug = route.match(
              /partial-gen-params-no-additional-lang\/en\/([\d]{1,})/
            )?.[1]

            if (langSlug) {
              langFetchSlug = langSlug
            }

            const slugSlug = route.match(
              /partial-gen-params-no-additional-slug\/en\/([\d]{1,})/
            )?.[1]

            if (slugSlug) {
              slugFetchSlug = slugSlug
            }
          }
        }
        console.log({ langFetchSlug, slugFetchSlug })

        for (const { pathname, slug } of [
          {
            pathname: '/partial-gen-params-no-additional-lang/en',
            slug: langFetchSlug,
          },
          {
            pathname: '/partial-gen-params-no-additional-slug/en',
            slug: slugFetchSlug,
          },
        ]) {
          const res = await fetch(next.url + `${pathname}/${slug}`)
          expect(res.status).toBe(200)
          expect(
            JSON.parse(
              cheerio
                .load(await res.text())('#params')
                .text()
            )
          ).toEqual({ lang: 'en', slug })
        }
      })
    }

    if (isNextDeploy) {
      registerFetchCacheTests(context)
    }

    if (!splitDev) {
      registerDynamicRenderingTests(context)
    }

    if (!process.env.CUSTOM_CACHE_HANDLER) {
      // A new static fallback is rendered with Flight headers stripped. Parsing
      // its malformed router state before that point would fail the render.
      test(
        'should serve Flight and HTML for a static fallback first requested via RSC',
        { skip: forceGate('prod') },
        async () => {
          const path = '/force-static/rsc-first'
          const rscResponse = await fetch(next.url + path, {
            headers: {
              rsc: '1',
              'next-router-state-tree': JSON.stringify(['', '']),
            },
          })
          expect(rscResponse.status).toBe(200)
          expect(rscResponse.headers.get('content-type')).toContain('text/x-component')
          expect(await rscResponse.text()).toContain('rsc-first')

          const htmlResponse = await fetch(next.url + path)
          expect(htmlResponse.status).toBe(200)
          const $ = cheerio.load(await htmlResponse.text())
          expect(JSON.parse($('#params').text())).toEqual({ slug: 'rsc-first' })
        }
      )
    }

    if (isNextDeploy) {
      registerRoutingTests(context)
    }

    if (isNextDeploy) {
      registerCacheApiTests(context)
    }

    if (process.env.CUSTOM_CACHE_HANDLER && !isNextDeploy) {
      test('should have logs from cache-handler', async () => {
        expect(await next.get<string>('cliOutput')).toContain('initialized custom cache-handler')
        expect(await next.get<string>('cliOutput')).toContain('cache-handler get')
        expect(await next.get<string>('cliOutput')).toContain('cache-handler set')
      })
    }
  })
}
