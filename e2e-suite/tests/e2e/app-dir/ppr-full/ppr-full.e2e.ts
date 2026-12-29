// Ported from test/e2e/app-dir/ppr-full/ppr-full.test.ts
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { computeCacheBustingSearchParam } from 'next/dist/shared/lib/router/utils/cache-busting-search-param.js'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

const { splitResponseWithPPRSentinel } = await loadRepoHelper<
  typeof import('../../../../../test/lib/e2e-utils/ppr.ts')
>('test/lib/e2e-utils/ppr.ts')

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'
const isNextStart = !isNextDev && !isNextDeploy

/** `getCacheHeader()` favors the generic header. */
const getCacheHeader = (res: Response) =>
  res.headers.get('x-nextjs-cache') || res.headers.get('x-vercel-cache')

/** `expectDirectives()`: exactly these directives, in any order. */
const expectDirectives = (header: string, directives: string[]) => {
  const split = header.split(',').map((directive) => directive.trim())
  expect(split).toEqual(expect.arrayContaining(directives))
  expect(split).toHaveLength(directives.length)
}

type Page = {
  pathname: string
  dynamic: boolean | 'force-dynamic' | 'force-static'
  revalidate?: number

  /**
   * If true, this indicates that the test case should not expect any content
   * to be sent as the static part.
   */
  emptyStaticPart?: boolean

  fallback?: boolean
}

const pages: Page[] = [
  { pathname: '/', dynamic: true },
  { pathname: '/nested/a', dynamic: true, revalidate: 120 },
  { pathname: '/nested/b', dynamic: true, revalidate: 120 },
  { pathname: '/nested/c', dynamic: true, revalidate: 120 },
  { pathname: '/metadata', dynamic: true, revalidate: 120 },
  { pathname: '/on-demand/a', dynamic: true },
  { pathname: '/on-demand/b', dynamic: true },
  { pathname: '/on-demand/c', dynamic: true },
  { pathname: '/loading/a', dynamic: true, revalidate: 120 },
  { pathname: '/loading/b', dynamic: true, revalidate: 120 },
  { pathname: '/loading/c', dynamic: true, revalidate: 120 },
  { pathname: '/static', dynamic: false },
  { pathname: '/no-suspense', dynamic: true, emptyStaticPart: true },
  { pathname: '/no-suspense/nested/a', dynamic: true, emptyStaticPart: true },
  { pathname: '/no-suspense/nested/b', dynamic: true, emptyStaticPart: true },
  { pathname: '/no-suspense/nested/c', dynamic: true, emptyStaticPart: true },
  { pathname: '/dynamic/force-dynamic', dynamic: 'force-dynamic' },
  { pathname: '/dynamic/force-dynamic/nested/a', dynamic: 'force-dynamic' },
  { pathname: '/dynamic/force-dynamic/nested/b', dynamic: 'force-dynamic' },
  { pathname: '/dynamic/force-dynamic/nested/c', dynamic: 'force-dynamic' },
  {
    pathname: '/dynamic/force-static',
    dynamic: 'force-static',
    revalidate: 120,
  },
]

const addCacheBustingSearchParam = async (pathname: string, headers: Record<string, string>) => {
  const cacheKey = await computeCacheBustingSearchParam(
    headers['next-router-prefetch'] ? '1' : '0',
    headers['next-router-segment-prefetch'],
    headers['next-router-state-tree'],
    headers['next-url']
  )

  if (cacheKey.length === 0) {
    return pathname
  }

  const url = new URL(pathname, 'http://localhost')
  url.searchParams.set('_rsc', cacheKey)
  return url.pathname + url.search
}

const setBeforeNav = (browser: Browser, now: number) =>
  browser.evaluate((value: number) => {
    ;(window as unknown as { beforeNav?: number }).beforeNav = value
    return null
  }, now)

const getBeforeNav = (browser: Browser) =>
  browser.evaluate(() => (window as unknown as { beforeNav?: number }).beforeNav ?? null)

// TODO(NAR-423): Migrate to Cache Components.
// The legacy route segment configs must be migrated before the fixture can build.
test.describe('ppr-full', { skip: forceGate('FIXME') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/ppr-full/ppr-full.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (pathname: string) =>
    cheerio.load(await (await fetch(next.url + pathname)).text())

  test.describe('Test Setup', () => {
    test('has all the test pathnames listed in the links component', async () => {
      // The component is JSX, which e2e cannot import, so read its `href`s.
      const component = await readFile(
        path.resolve(
          import.meta.dirname,
          '../../../../../test/e2e/app-dir/ppr-full/components/links.jsx'
        ),
        'utf8'
      )
      const links = [...component.matchAll(/href: '([^']+)'/g)].map(([, href]) => href)
      for (const { pathname } of pages) {
        expect(links).toContain(pathname)
      }
    })
  })

  test.describe('Metadata', () => {
    test('should set the right metadata when generateMetadata uses dynamic APIs', async ({
      browser,
    }) => {
      await openPage(browser, next, '/metadata')

      await expect(browser).toHaveTitle('Metadata')
    })
  })

  test.describe('HTML Response', () => {
    for (const { pathname, dynamic, revalidate, emptyStaticPart } of pages) {
      test.describe(`for ${pathname}`, () => {
        test.beforeAll(async () => {
          // Hit the page once to populate the cache.
          const res = await fetch(next.url + pathname)

          // Consume the response body to ensure the cache is populated.
          await res.text()
        })

        test('should allow soft navigations to and from the / page', async ({ browser }) => {
          await openPage(browser, next, '/')

          await browser.locator(`[data-pathname="/"]`).waitFor({ timeout: 10_000 })

          // Add a window var so we can detect if there was a full navigation.
          const now = Date.now()
          await setBeforeNav(browser, now)

          // Navigate to the page and wait for the page to load.
          await browser.locator(`a[href="${pathname}"]`).first().click()
          await browser.locator(`[data-pathname="${pathname}"]`).waitFor({ timeout: 10_000 })

          // Ensure we did a client navigation and not a full page navigation.
          let beforeNav = await getBeforeNav(browser)
          expect(beforeNav).toBe(now)

          // Navigate back to the home page and wait for the page to load.
          await browser.locator(`a[href="/"]`).first().click()
          await browser.locator(`[data-pathname="/"]`).waitFor({ timeout: 10_000 })

          // Ensure we did a client navigation and not a full page navigation.
          beforeNav = await getBeforeNav(browser)
          expect(beforeNav).toBe(now)
        })

        test('should allow navigations to and from a pages/ page', async ({ browser }) => {
          await openPage(browser, next, pathname)

          await browser.locator(`[data-pathname="${pathname}"]`).waitFor({ timeout: 10_000 })

          // Add a window var so we can detect if there was a full navigation.
          const now = Date.now()
          await setBeforeNav(browser, now)

          // Navigate to the pages page and wait for the page to load.
          await browser.locator(`a[href="/pages"]`).first().click()
          await browser.locator('[data-pathname="/pages"]').waitFor({ timeout: 10_000 })

          // Ensure we did a full page navigation, and not a client navigation.
          let beforeNav = await getBeforeNav(browser)
          expect(beforeNav).not.toBe(now)

          await setBeforeNav(browser, now)

          // Navigate back and wait for the page to load.
          await browser.locator(`a[href="${pathname}"]`).first().click()
          await browser.locator(`[data-pathname="${pathname}"]`).waitFor({ timeout: 10_000 })

          // Ensure we did a full page navigation, and not a client navigation.
          beforeNav = await getBeforeNav(browser)
          expect(beforeNav).not.toBe(now)
        })

        test('should have correct headers', async () => {
          const res = await fetch(next.url + pathname)
          expect(res.status).toEqual(200)
          expect(res.headers.get('content-type')).toEqual('text/html; charset=utf-8')

          const cacheControl = res.headers.get('cache-control')
          if (isNextDeploy) {
            expect(cacheControl).toEqual('public, max-age=0, must-revalidate')
          } else if (isNextDev) {
            expect(cacheControl).toEqual('no-store')
          } else if (dynamic === false || dynamic === 'force-static') {
            expect(cacheControl).toEqual(
              revalidate === undefined
                ? `s-maxage=31536000`
                : `s-maxage=${revalidate}, stale-while-revalidate=${31536000 - revalidate}`
            )
          } else {
            expect(cacheControl).toEqual('private, no-cache, no-store, max-age=0, must-revalidate')
          }

          // The cache header is not relevant in development and is not
          // deterministic enough for this table test to verify.
          if (isNextDev) return

          if (!isNextDeploy && (dynamic === false || dynamic === 'force-static')) {
            expect(res.headers.get('x-nextjs-cache')).toEqual('HIT')
          } else {
            expect(res.headers.get('x-nextjs-cache')).toEqual(null)
          }
        })

        if (dynamic === true && !isNextDev && !isNextDeploy) {
          test('should cache the static part', async () => {
            const dynamicValue = `${Date.now()}:${Math.random()}`

            const [staticPart, dynamicPart] = await splitResponseWithPPRSentinel(async () => {
              const res = await fetch(next.url + pathname, {
                headers: {
                  'X-Test-Input': dynamicValue,
                },
              })
              expect(res.status).toBe(200)

              return res.body
            })

            // The dynamic part should contain the dynamic input.
            expect(dynamicPart).toContain(dynamicValue)

            // The static part should not contain the dynamic input.
            if (emptyStaticPart) {
              expect(staticPart).toBe('')
            } else {
              expect(staticPart).toContain('Dynamic Loading...')
              expect(staticPart).not.toContain(dynamicValue)
            }
          })
        }

        if (dynamic === true || dynamic === 'force-dynamic') {
          test('should resume with dynamic content', async () => {
            const expected = `${Date.now()}:${Math.random()}`
            const res = await fetch(next.url + pathname, {
              headers: { 'X-Test-Input': expected },
            })
            expect(res.status).toEqual(200)
            expect(res.headers.get('content-type')).toEqual('text/html; charset=utf-8')
            const html = await res.text()
            expect(html).toContain(expected)
            expect(html).not.toContain('MISSING:USER-AGENT')
            expect(html).toContain('</html>')
          })
        } else {
          test('should not contain dynamic content', async () => {
            const unexpected = `${Date.now()}:${Math.random()}`
            const res = await fetch(next.url + pathname, {
              headers: { 'X-Test-Input': unexpected },
            })
            expect(res.status).toEqual(200)
            expect(res.headers.get('content-type')).toEqual('text/html; charset=utf-8')
            const html = await res.text()
            expect(html).not.toContain(unexpected)
            if (dynamic !== false) {
              expect(html).toContain('MISSING:USER-AGENT')
              expect(html).toContain('MISSING:X-TEST-INPUT')
            }
            expect(html).toContain('</html>')
          })
        }
      })
    }
  })

  if (!isNextDev) {
    test.describe('HTML Fallback', () => {
      // We'll attempt to load N pages, all of which will not exist in the cache.
      const pathnames: Array<{
        pathname: string
        slug: string
        client: boolean
      }> = []
      const patterns: Array<
        [generator: (slug: string) => string, client: boolean, nested: boolean]
      > = [
        [(slug) => `/fallback/params/${slug}`, false, false],
        [(slug) => `/fallback/use-pathname/${slug}`, true, false],
        [(slug) => `/fallback/use-params/${slug}`, true, false],
        [(slug) => `/fallback/use-selected-layout-segment/${slug}`, true, false],
        [(slug) => `/fallback/use-selected-layout-segments/${slug}`, true, false],
        [(slug) => `/fallback/nested/params/${slug}`, false, true],
        [(slug) => `/fallback/nested/use-pathname/${slug}`, true, true],
        [(slug) => `/fallback/nested/use-params/${slug}`, true, true],
        [(slug) => `/fallback/nested/use-selected-layout-segment/${slug}`, true, true],
        [(slug) => `/fallback/nested/use-selected-layout-segments/${slug}`, true, true],
      ]
      const pad = (num: number) => String(num).padStart(2, '0')
      for (let i = 1; i < 2; i++) {
        for (const [pattern, client, nested] of patterns) {
          let slug: string
          if (nested) {
            const slugs: string[] = []
            for (let j = i + 1; j < i + 2; j++) {
              slugs.push(`slug-${pad(i)}/slug-${pad(j)}`)
            }
            slug = slugs.join('/')
          } else {
            slug = `slug-${pad(i)}`
          }

          pathnames.push({ pathname: pattern(slug), slug, client })
        }
      }

      for (const { pathname, slug, client } of pathnames) {
        test.describe(`for ${pathname}`, () => {
          test('should render the fallback HTML immediately', async ({ browser }) => {
            const [staticPart, dynamicPart] = await splitResponseWithPPRSentinel(async () => {
              const res = await fetch(next.url + pathname)
              expect(res.status).toBe(200)

              return res.body
            })

            // Expect that there is a static part of the response, implying that
            // the fallback shell was sent immediately.
            expect(staticPart.length).toBeGreaterThan(0)

            // Expect that there is a dynamic part of the response, implying that
            // the dynamic part was sent after the static part.
            expect(dynamicPart.length).toBeGreaterThan(0)

            if (client) {
              await openPage(browser, next, pathname)
              await browser.locator('[data-slug]').first().waitFor({ timeout: 10_000 })
              await expect(browser.locator('[data-slug]').first()).toContainText(slug)
            } else {
              // The static part should not contain the dynamic parameter.
              let $ = cheerio.load(staticPart)
              let data = $('[data-slug]').text()
              expect(data).not.toContain(slug)
              expect($('[data-slug]').closest('[hidden]').length).toBe(0)

              // The dynamic part should contain the dynamic parameter.
              $ = cheerio.load(dynamicPart)
              data = $('[data-slug]').text()
              expect(data).toContain(slug)
              expect($('[data-slug]').closest('[hidden]').length).toBe(1)

              // The static part should contain the fallback shell.
              expect(staticPart).toContain('data-fallback')
            }
          })
        })
      }

      test.describe('Dynamic Shell', () => {
        test('should render the fallback shell on first visit', async () => {
          const random = Math.random().toString(16).slice(2)
          const pathname = `/fallback/dynamic/params/on-first-visit-${random}`
          const $ = await render$(pathname)
          expect($('[data-slug]').closest('[hidden]').length).toBe(1)
          expect($('[data-agent]').closest('[hidden]').length).toBe(1)
        })

        test('should render the fallback shell every time', async () => {
          const random = Math.random().toString(16).slice(2)
          const pathname = `/fallback/dynamic/params/on-second-visit-${random}`

          let $ = await render$(pathname)
          expect($('[data-slug]').closest('[hidden]').length).toBe(1)
          expect($('[data-agent]').closest('[hidden]').length).toBe(1)

          for (let i = 0; i < 10; i++) {
            $ = await render$(pathname)
            expect($('[data-slug]').closest('[hidden]').length).toBe(1)
            expect($('[data-agent]').closest('[hidden]').length).toBe(1)
          }
        })

        test('should render the fallback shell even if the page is static', async () => {
          const random = Math.random().toString(16).slice(2)
          const pathname = `/fallback/params/on-second-visit-${random}`

          // Expect that the slug had to be resumed.
          let $ = await render$(pathname)
          expect($('[data-slug]').closest('[hidden]').length).toBe(1)

          for (let i = 0; i < 10; i++) {
            $ = await render$(pathname)
            expect($('[data-slug]').closest('[hidden]').length).toBe(1)
          }
        })

        test('will not revalidate the fallback shell', async () => {
          const random = Math.random().toString(16).slice(2)
          const pathname = `/fallback/dynamic/params/revalidate-${random}`

          let $ = await render$(pathname)
          const fallbackID = $('[data-layout]').data('layout') as string

          // Now let's revalidate the page.
          await fetch(`${next.url}/api/revalidate?pathname=${encodeURIComponent(pathname)}`)

          // We expect to get the fallback shell again.
          $ = await render$(pathname)
          expect($('[data-layout]').data('layout')).toBe(fallbackID)

          // Let's wait for the page to be revalidated.
          await expect(async () => {
            $ = await render$(pathname)
            const newDynamicID = $('[data-layout]').data('layout') as string
            expect(newDynamicID).toBe(fallbackID)
          }).toPass({ timeout: 3_000 })
        })

        /**
         * This test is really here to just to force the the suite to have the expected route
         * as part of the build. If this failed we'd get a build error and all the tests would fail
         */
        test('will allow dynamic fallback shells even when static is enforced', async () => {
          const random = Math.random().toString(16).slice(2)
          const pathname = `/fallback/dynamic/params/revalidate-${random}`

          let $ = await render$(pathname)
          expect($('[data-slug]').text()).toBe(`revalidate-${random}`)
        })
      })

      test('should allow client layouts without postponing fallback if params are not accessed', async () => {
        const $ = await render$('/fallback/client/params/page/slug-01')

        let selector = $('[data-file="app/fallback/client/params/[slug]/loading"]')
        expect(selector.length).toBe(1)
        expect(selector.closest('[hidden]').length).toBe(0)

        selector = $('[data-file="app/fallback/client/params/[slug]/layout"]')
        expect(selector.length).toBe(1)
        expect(selector.closest('[hidden]').length).toBe(0)

        selector = $('[data-file="app/fallback/client/params/[slug]/page"]')
        expect(selector.length).toBe(1)
        expect(selector.closest('[hidden]').length).toBe(1)
      })

      test('should postpone in client layout when fallback params are accessed', async () => {
        const $ = await render$('/fallback/client/params/layout/slug-01')

        let selector = $('[data-fallback="true"]')
        expect(selector.length).toBe(1)
        expect(selector.closest('[hidden]').length).toBe(0)

        selector = $('[data-file="app/fallback/client/params/[slug]/layout"]')
        expect(selector.length).toBe(1)
        expect(selector.closest('[hidden]').length).toBe(1)

        selector = $('[data-file="app/fallback/client/params/[slug]/page"]')
        expect(selector.length).toBe(1)
        expect(selector.closest('[hidden]').length).toBe(1)
      })
    })
  }

  test.describe('Navigation Signals', () => {
    for (const { signal, statusCode, pathnames } of [
      {
        signal: 'notFound()' as const,
        statusCode: 404,
        pathnames: ['/navigation/not-found', '/navigation/not-found/dynamic'],
      },
      {
        signal: 'redirect()' as const,
        statusCode: 307,
        pathnames: ['/navigation/redirect', '/navigation/redirect/dynamic'],
      },
    ]) {
      test.describe(signal, () => {
        for (const pathname of pathnames) {
          test.describe(`for ${pathname}`, () => {
            test('should have correct headers', async () => {
              const res = await fetch(next.url + pathname, {
                redirect: 'manual',
              })
              expect(res.status).toEqual(signal === 'redirect()' ? 307 : 404)
              expect(res.headers.get('content-type')).toEqual('text/html; charset=utf-8')

              if (isNextStart) {
                expect(res.headers.get('cache-control')).toEqual('s-maxage=31536000')
              }

              if (isNextDeploy) {
                expectDirectives(res.headers.get('cache-control') || '', [
                  'public',
                  'max-age=0',
                  'must-revalidate',
                ])
              }

              if (signal === 'redirect()') {
                const location = res.headers.get('location')
                expect(location).not.toBeNull()
                expect(typeof location).toEqual('string')

                // The URL returned in `Location` is absolute, so we need to parse it
                // to get the pathname.
                const url = new URL(location!)
                expect(url.pathname).toEqual('/navigation/redirect/location')
              }
            })

            if (pathname.endsWith('/dynamic') && !isNextDeploy) {
              test('should cache the static part', async () => {
                const [staticPart, dynamicPart] = await splitResponseWithPPRSentinel(async () => {
                  const res = await fetch(next.url + pathname, {
                    redirect: 'manual',
                  })

                  expect(res.status).toBe(statusCode)

                  return res.body
                })

                expect(staticPart.length).toBeGreaterThan(0)
                expect(dynamicPart.length).toEqual(0)
              })
            }
          })
        }
      })
    }
  })

  if (!isNextDev) {
    test.describe('Prefetch RSC Response', () => {
      for (const { pathname, revalidate } of pages) {
        test.describe(`for ${pathname}`, () => {
          test('should have correct headers', async () => {
            await expect(async () => {
              const headers = {
                rsc: '1',
                'next-router-prefetch': '1',
              }
              const urlWithCacheBusting = await addCacheBustingSearchParam(pathname, headers)

              const res = await fetch(next.url + urlWithCacheBusting, {
                headers,
              })

              expect(res.status).toEqual(200)
              expect(res.headers.get('content-type')).toEqual('text/x-component')

              if (isNextDeploy) {
                expectDirectives(res.headers.get('cache-control') || '', [
                  'public',
                  'max-age=0',
                  'must-revalidate',
                ])
              } else {
                expect(res.headers.get('cache-control')).toEqual(
                  revalidate === undefined
                    ? `s-maxage=31536000`
                    : `s-maxage=${revalidate}, stale-while-revalidate=${31536000 - revalidate}`
                )
              }

              expect(getCacheHeader(res)).toBe('HIT')
            }).toPass({ timeout: 3_000 })
          })

          test('should not contain dynamic content', async () => {
            const unexpected = `${Date.now()}:${Math.random()}`
            const headers = {
              rsc: '1',
              'next-router-prefetch': '1',
              'X-Test-Input': unexpected,
            }
            const urlWithCacheBusting = await addCacheBustingSearchParam(pathname, headers)

            const res = await fetch(next.url + urlWithCacheBusting, {
              headers,
            })
            expect(res.status).toEqual(200)
            expect(res.headers.get('content-type')).toEqual('text/x-component')
            const text = await res.text()
            expect(text).not.toContain(unexpected)
          })
        })
      }
    })

    test.describe('Dynamic RSC Response', () => {
      for (const { pathname, dynamic } of pages) {
        test.describe(`for ${pathname}`, () => {
          test('should have correct headers', async () => {
            const headers = { rsc: '1' }
            const urlWithCacheBusting = await addCacheBustingSearchParam(pathname, headers)

            let res = await fetch(next.url + urlWithCacheBusting, {
              headers,
            })
            expect(res.status).toEqual(200)
            expect(res.headers.get('content-type')).toEqual('text/x-component')
            expectDirectives(res.headers.get('cache-control') || '', [
              'private',
              'no-store',
              'no-cache',
              'max-age=0',
              'must-revalidate',
            ])

            if (isNextDeploy) {
              expect(getCacheHeader(res)).toMatch(/MISS|HIT|PRERENDER/)
            } else {
              expect(res.headers.get('x-nextjs-cache')).toEqual(null)
            }
          })

          if (dynamic === true || dynamic === 'force-dynamic') {
            test('should contain dynamic content', async () => {
              const expected = `${Date.now()}:${Math.random()}`
              const headers = {
                rsc: '1',
                'X-Test-Input': expected,
              }
              const urlWithCacheBusting = await addCacheBustingSearchParam(pathname, headers)

              const res = await fetch(next.url + urlWithCacheBusting, {
                headers,
              })
              expect(res.status).toEqual(200)
              expect(res.headers.get('content-type')).toEqual('text/x-component')
              const text = await res.text()
              expect(text).toContain(expected)
            })
          } else {
            test('should not contain dynamic content', async () => {
              const unexpected = `${Date.now()}:${Math.random()}`
              const headers = {
                rsc: '1',
                'X-Test-Input': unexpected,
              }
              const urlWithCacheBusting = await addCacheBustingSearchParam(pathname, headers)

              const res = await fetch(next.url + urlWithCacheBusting, {
                headers,
              })
              expect(res.status).toEqual(200)
              expect(res.headers.get('content-type')).toEqual('text/x-component')
              const text = await res.text()
              expect(text).not.toContain(unexpected)
            })
          }
        })
      }
    })

    test.describe('Dynamic Data pages', () => {
      test.describe('Optimistic UI', () => {
        test('should initially render with optimistic UI', async ({ browser }) => {
          const $ = await render$('/dynamic-data?foo=bar')

          // We defined some server html let's make sure it flushed both in the head
          // There may be additional flushes in the body but we want to ensure that
          // server html is getting inserted in the shell correctly here
          const serverHTML = $('head meta[name="server-html"]')
          expect(serverHTML.length).toEqual(1)
          expect($(serverHTML[0]).attr('content')).toEqual('0')

          // We expect the server HTML to be the optimistic output
          expect($('#foosearch').text()).toEqual('foo search: optimistic')

          // We expect hydration to patch up the render with dynamic data
          // from the resume
          await openPage(browser, next, '/dynamic-data?foo=bar')
          await browser.locator('#foosearch').waitFor({ timeout: 10_000 })
          expect(
            await browser.evaluate(() => document.getElementById('foosearch')!.textContent)
          ).toEqual('foo search: bar')
        })
        test('should render entirely statically with force-static', async ({ browser }) => {
          const $ = await render$('/dynamic-data/force-static?foo=bar')

          // We defined some server html let's make sure it flushed both in the head
          // There may be additional flushes in the body but we want to ensure that
          // server html is getting inserted in the shell correctly here
          const serverHTML = $('head meta[name="server-html"]')
          expect(serverHTML.length).toEqual(1)
          expect($(serverHTML[0]).attr('content')).toEqual('0')

          // We expect the server HTML to be forced static so no params
          // were made available but also nothing threw and was caught for
          // optimistic UI
          expect($('#foosearch').text()).toEqual('foo search: ')

          // There is no hydration mismatch, we continue to have empty searchParams
          await openPage(browser, next, '/dynamic-data/force-static?foo=bar')
          await browser.locator('#foosearch').waitFor({ timeout: 10_000 })
          expect(
            await browser.evaluate(() => document.getElementById('foosearch')!.textContent)
          ).toEqual('foo search: ')
        })
        test('should render entirely dynamically when force-dynamic', async () => {
          const $ = await render$('/dynamic-data/force-dynamic?foo=bar')

          // We defined some server html let's make sure it flushed both in the head
          // There may be additional flushes in the body but we want to ensure that
          // server html is getting inserted in the shell correctly here
          const serverHTML = $('head meta[name="server-html"]')
          expect(serverHTML.length).toEqual(1)
          expect($(serverHTML[0]).attr('content')).toEqual('0')

          // We expect the server HTML to render dynamically
          expect($('#foosearch').text()).toEqual('foo search: bar')
        })
      })
    })
  }
})
