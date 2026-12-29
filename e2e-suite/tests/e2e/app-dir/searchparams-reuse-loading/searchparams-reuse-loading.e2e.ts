// Ported from test/e2e/app-dir/searchparams-reuse-loading/searchparams-reuse-loading.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { element } from '../element.util.ts'

test.describe('searchparams-reuse-loading', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/searchparams-reuse-loading/searchparams-reuse-loading.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should re-use the prefetched loading state when navigating to a new searchParam value', async ({
    browser,
  }) => {
    await openPage(browser, next, '/search')
    await element(browser, '#page-content', 10_000)

    // trigger a transition by submitting a new search
    await (await element(browser, 'input')).pressSequentially('test')
    await (await element(browser, 'button')).click()

    const loading = await element(browser, '#loading', 10_000)
    await expect(loading).toHaveText('Loading...')

    const searchValue = await element(browser, '#search-value', 10_000)
    await expect(searchValue).toHaveText('Search Value: test')

    // One more time!
    await (await element(browser, 'input')).pressSequentially('another')
    await (await element(browser, 'button')).click()

    const newLoading = await element(browser, '#loading', 10_000)
    await expect(newLoading).toHaveText('Loading...')

    const newSearchValue = await element(browser, '#search-value', 10_000)
    await expect(newSearchValue).toHaveText('Search Value: another')
  })

  test('should properly render root page with searchParams when prefetch is aliased', async ({
    browser,
  }) => {
    await openPage(browser, next, '/search-params')
    await (await element(browser, "[href='/?id=1']")).click()
    await expect(await element(browser, '#root-params', 10_000)).toHaveText('{"id":"1"}')
  })

  test('should reflect the correct searchParams when re-using the same page segment', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await (await element(browser, "[href='/params-first']")).click()
    await (await element(browser, "[href='/params-first?page=2']")).click()
    await expect.poll(() => browser.url(), { timeout: 3_000 }).toContain('/params-first?page=2')
    await expect(await element(browser, 'h1')).toHaveText('You are on page "2".')
    await (await element(browser, "[href='/params-first?page=3']")).click()
    await expect.poll(() => browser.url(), { timeout: 3_000 }).toContain('/params-first?page=3')
    await expect(await element(browser, 'h1')).toHaveText('You are on page "3".')
    await (await element(browser, "[href='/params-first?page=4']")).click()
    await expect.poll(() => browser.url(), { timeout: 3_000 }).toContain('/params-first?page=4')
    await expect(await element(browser, 'h1')).toHaveText('You are on page "4".')
    await (await element(browser, "[href='/params-first']")).click()
    await expect(async () => {
      const currentUrl = new URL(await browser.url())
      expect(currentUrl.pathname).toBe('/params-first')
      expect(currentUrl.search).toBe('')
    }).toPass({ timeout: 3_000 })
    await expect(await element(browser, 'h1')).toHaveText('You are on the root page.')
  })

  test('should reflect the correct searchParams when the root page is prefetched first', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await (await element(browser, "[href='/root-page-first']")).click()
    await (await element(browser, "[href='/root-page-first?page=2']")).click()
    await expect.poll(() => browser.url(), { timeout: 3_000 }).toContain('/root-page-first?page=2')
    await expect(await element(browser, 'h1')).toHaveText('You are on page "2".')
    await (await element(browser, "[href='/root-page-first']")).click()
    await expect(async () => {
      const currentUrl = new URL(await browser.url())
      expect(currentUrl.pathname).toBe('/root-page-first')
      expect(currentUrl.search).toBe('')
    }).toPass({ timeout: 3_000 })
    await expect(await element(browser, 'h1')).toHaveText('You are on the root page.')
  })

  test.describe('when aliasing is skipped', () => {
    test('should work for not found pages', async ({ browser }) => {
      await openPage(browser, next, '/mpa-navs')
      await (await element(browser, "[href='/non-existent-page?id=1']")).click()

      // the first link would have been the "aliased" entry since it was prefetched first. Validate that it's the correct URL
      await expect
        .poll(() => browser.url(), { timeout: 3_000 })
        .toContain('/non-existent-page?id=1')

      await expect(await element(browser, 'h2')).toHaveText('This page could not be found.')

      // The other link would have attempted to use the aliased entry. Ensure the browser ends up on the correct page
      await openPage(browser, next, '/mpa-navs', { waitHydration: false })
      await expect.poll(() => browser.url(), { timeout: 3_000 }).toContain('/mpa-navs')
      await (await element(browser, "[href='/non-existent-page?id=2']")).click()
      await expect
        .poll(() => browser.url(), { timeout: 3_000 })
        .toContain('/non-existent-page?id=2')
      await expect(await element(browser, 'h2')).toHaveText('This page could not be found.')
    })

    test('should work for route handlers', async ({ browser }) => {
      await openPage(browser, next, '/mpa-navs')
      await (await element(browser, "[href='/route-handler?param=1']")).click()
      await expect.poll(() => browser.url(), { timeout: 3_000 }).toContain('/route-handler?param=1')

      await openPage(browser, next, '/mpa-navs', { waitHydration: false })
      await expect.poll(() => browser.url(), { timeout: 3_000 }).toContain('/mpa-navs')

      await (await element(browser, "[href='/route-handler?param=2']")).click()
      await expect.poll(() => browser.url(), { timeout: 3_000 }).toContain('/route-handler?param=2')
    })

    test('should work for navigating to pages dir', async ({ browser }) => {
      await openPage(browser, next, '/mpa-navs')
      await (await element(browser, "[href='/pages-dir?param=1']")).click()

      await expect(async () => {
        await expect(await element(browser, 'body')).toContainText('Hello from pages dir! 1')
        expect(await browser.url()).toContain('/pages-dir?param=1')
      }, 'Waiting for pages-dir?param=1 to load').toPass({ timeout: 10_000, intervals: [1_000] })

      await openPage(browser, next, '/mpa-navs', { waitHydration: false })
      await (await element(browser, "[href='/pages-dir?param=2']")).click()

      await expect(async () => {
        await expect(await element(browser, 'body')).toContainText('Hello from pages dir! 2')
        expect(await browser.url()).toContain('/pages-dir?param=2')
      }, 'Waiting for pages-dir?param=2 to load').toPass({ timeout: 10_000, intervals: [1_000] })
    })
  })

  // Dev doesn't perform prefetching, so this test is skipped, as it relies on intercepting
  // prefetch network requests.
  if (!isNextDev) {
    type StalledRequest = { resolve: () => Promise<void> }

    function createRscRequestTracker() {
      const requests = new Map<string, StalledRequest>()
      const waiters = new Map<string, (req: StalledRequest) => void>()

      return {
        has(key: string) {
          return requests.has(key)
        },
        register(key: string, req: StalledRequest) {
          if (requests.has(key)) {
            throw new Error('Duplicate request')
          }
          requests.set(key, req)
          const waiter = waiters.get(key)
          if (waiter) {
            waiters.delete(key)
            waiter(req)
          }
        },
        waitFor(key: string, timeoutMs = 10_000): Promise<StalledRequest> {
          const existing = requests.get(key)
          if (existing) {
            return Promise.resolve(existing)
          }
          return new Promise<StalledRequest>((resolve, reject) => {
            const timer = setTimeout(() => {
              waiters.delete(key)
              reject(new Error(`Timed out waiting for dynamic RSC request for "${key}"`))
            }, timeoutMs)
            waiters.set(key, (req) => {
              clearTimeout(timer)
              resolve(req)
            })
          })
        },
      }
    }

    for (const { path, label } of [
      { path: '/', label: 'Without Middleware' },
      { path: '/with-middleware', label: 'With Middleware' },
    ]) {
      test.describe(label, () => {
        test('should correctly return different RSC data for full prefetches with different searchParam values', async ({
          browser,
        }) => {
          // TODO: Skipped in deploy tests when middleware is present
          const rscRequests = createRscRequestTracker()

          // Track prefetch requests to know when initial prefetching is done
          const prefetchRequests = new Set<string>()
          let prefetchResolve: (() => void) | undefined
          let prefetchDelayStarted = false
          const prefetchPromise = new Promise<void>((resolve) => {
            prefetchResolve = resolve
            // Fallback timeout to prevent hanging
            setTimeout(() => resolve(), 5000)
          })

          let interceptRequests = false
          await openPage(browser, next, path, {
            beforePageLoad(page) {
              page.route(
                (url) => {
                  return url.pathname.includes('search-params')
                },
                async (route) => {
                  const request = route.request()
                  const headers = request.headers()
                  const url = new URL(request.url())

                  // Track prefetch requests during initial load
                  if (headers['next-router-prefetch'] && !interceptRequests) {
                    const prefetchKey = url.pathname + url.search
                    prefetchRequests.add(prefetchKey)
                    await route.continue()

                    // Wait for initial prefetch burst to complete
                    // Add small delay after seeing prefetches to let any redirects complete
                    if (prefetchRequests.size >= 2 && !prefetchDelayStarted) {
                      prefetchDelayStarted = true
                      setTimeout(() => prefetchResolve?.(), 500)
                    }
                    return
                  }

                  // Normalize path to ignore differences between middleware and non-middleware cases
                  const normalizedPath = url.pathname.replace(/\/someValue$/, '')
                  const promiseKey = normalizedPath + '?id=' + url.searchParams.get('id')

                  if (!interceptRequests) {
                    return route.continue()
                  }

                  if (headers['rsc'] === '1' && !headers['next-router-prefetch']) {
                    // Create a promise that will be resolved by the later test code
                    let resolvePromise: () => void
                    const promise = new Promise<void>((res) => {
                      resolvePromise = res
                    })

                    rscRequests.register(promiseKey, {
                      resolve: async () => {
                        await route.continue()
                        // wait a moment to ensure the response is received
                        await new Promise((res) => setTimeout(res, 500))
                        resolvePromise()
                      },
                    })

                    // Await the promise to effectively stall the request
                    await promise
                  } else {
                    await route.continue()
                  }
                }
              )
            },
          })

          const basePath = path === '/' ? '' : path
          const searchParamsPagePath = `${basePath}/search-params`

          // Wait for all expected prefetch requests (including full prefetches
          // and any middleware redirects) to finish before intercepting dynamic
          // navigation requests, otherwise an in-flight `prefetch={true}` full
          // prefetch (which has no `next-router-prefetch` header) can be
          // misclassified as a navigation request.
          await prefetchPromise
          await waitForIdleNetwork()
          interceptRequests = true
          // The first link we click is "auto" prefetched.
          await (await element(browser, `[href="${searchParamsPagePath}?id=1"]`)).click()

          // We expect to click it and immediately see a loading state
          await expect(await element(browser, '#loading')).toHaveText('Loading...')
          // We only resolve the dynamic request after we've confirmed loading exists,
          // to avoid a race where the dynamic request handles the loading state instead.
          const dynamicRequest1 = await rscRequests.waitFor(`${searchParamsPagePath}?id=1`)

          // resolve the promise
          await dynamicRequest1.resolve()

          // Confirm the params are correct
          await expect(await element(browser, '#params', 10_000)).toHaveText('{"id":"1"}')

          await (await element(browser, `[href='${path}']`)).click()

          // Do the exact same thing again, for another prefetch auto link, to ensure
          // loading works as expected and we get different search params
          await (await element(browser, `[href="${searchParamsPagePath}?id=2"]`)).click()
          await expect(await element(browser, '#loading')).toHaveText('Loading...')
          const dynamicRequest2 = await rscRequests.waitFor(`${searchParamsPagePath}?id=2`)

          // resolve the promise
          await dynamicRequest2.resolve()

          await expect(await element(browser, '#params', 10_000)).toHaveText('{"id":"2"}')

          // Dev mode doesn't perform full prefetches, so this test is conditional
          await (await element(browser, `[href='${path}']`)).click()

          await (await element(browser, `[href="${searchParamsPagePath}?id=3"]`)).click()
          expect(rscRequests.has(`${searchParamsPagePath}?id=3`)).toBe(false)
          // no need to resolve any dynamic requests, as this is a full prefetch
          await expect(await element(browser, '#params', 10_000)).toHaveText('{"id":"3"}')
        })
      })
    }

    // /search-params (full) to /search-params?id=1 (missing)
    // navigation will use loading from the full prefetch
    test('should re-use loading from "full" prefetch for param-full URL when navigating to param-less route', async ({
      browser,
    }) => {
      const rscRequests = createRscRequestTracker()

      let interceptRequests = false
      await openPage(browser, next, '/onclick-navs/version-1', {
        beforePageLoad(page) {
          page.route('**/search-params*', async (route) => {
            if (!interceptRequests) {
              return route.continue()
            }

            const request = route.request()
            const headers = request.headers()
            const url = new URL(request.url())
            const promiseKey =
              url.pathname + (url.searchParams.has('id') ? `?id=${url.searchParams.get('id')}` : '')

            if (headers['rsc'] === '1' && !headers['next-router-prefetch']) {
              // Create a promise that will be resolved by the later test code
              let resolvePromise: () => void
              const promise = new Promise<void>((res) => {
                resolvePromise = res
              })

              rscRequests.register(promiseKey, {
                resolve: async () => {
                  await route.continue()
                  // wait a moment to ensure the response is received
                  await new Promise((res) => setTimeout(res, 500))
                  resolvePromise()
                },
              })

              // Await the promise to effectively stall the request
              await promise
            } else {
              await route.continue()
            }
          })
        },
      })

      await waitForIdleNetwork()
      interceptRequests = true

      // The button will trigger a router.push to the search-params route
      // we use a button to ensure there was no automatic prefetching of this URL
      await (await element(browser, 'button')).click()

      // We expect to click it and immediately see a loading state
      await expect(await element(browser, '#loading')).toHaveText('Loading...')

      // We only resolve the dynamic request after we've confirmed loading exists,
      // to avoid a race where the dynamic request handles the loading state instead.
      const dynamicRequest = await rscRequests.waitFor('/search-params')

      // resolve the promise
      await dynamicRequest.resolve()

      // Confirm the params are correct - we navigated to a page without params so we expect an empty object
      await expect(await element(browser, '#params', 10_000)).toHaveText('{}')

      await browser.back()

      // Navigating to the prefetch: true page should not trigger a new request and should immediately render the content
      await (await element(browser, "[href='/search-params?id=1']")).click()
      expect(rscRequests.has('/search-params?id=1')).toBe(false)
      await expect(await element(browser, '#params', 10_000)).toHaveText('{"id":"1"}')
    })

    // /search-params?id=1 (full) to /search-params (missing)
    // navigation will use loading from the full prefetch
    test('should re-use loading from "full" prefetch for param-less URL when navigating to param-full route', async ({
      browser,
    }) => {
      const rscRequests = createRscRequestTracker()

      let interceptRequests = false
      await openPage(browser, next, '/onclick-navs/version-2', {
        beforePageLoad(page) {
          page.route('**/search-params*', async (route) => {
            if (!interceptRequests) {
              return route.continue()
            }

            const request = route.request()
            const headers = request.headers()
            const url = new URL(request.url())
            const promiseKey =
              url.pathname + (url.searchParams.has('id') ? `?id=${url.searchParams.get('id')}` : '')

            if (headers['rsc'] === '1' && !headers['next-router-prefetch']) {
              // Create a promise that will be resolved by the later test code
              let resolvePromise: () => void
              const promise = new Promise<void>((res) => {
                resolvePromise = res
              })

              rscRequests.register(promiseKey, {
                resolve: async () => {
                  await route.continue()
                  // wait a moment to ensure the response is received
                  await new Promise((res) => setTimeout(res, 500))
                  resolvePromise()
                },
              })

              // Await the promise to effectively stall the request
              await promise
            } else {
              await route.continue()
            }
          })
        },
      })

      await waitForIdleNetwork()
      interceptRequests = true

      // The button will trigger a router.push to the search-params?id=1 route
      // we use a button to ensure there was no automatic prefetching of this URL
      await (await element(browser, 'button')).click()

      // We expect to click it and immediately see a loading state
      await expect(await element(browser, '#loading')).toHaveText('Loading...')

      // We only resolve the dynamic request after we've confirmed loading exists,
      // to avoid a race where the dynamic request handles the loading state instead.
      const dynamicRequest = await rscRequests.waitFor('/search-params?id=1')

      // resolve the promise
      await dynamicRequest.resolve()

      // Confirm the params are correct
      await expect(await element(browser, '#params', 10_000)).toHaveText('{"id":"1"}')

      await browser.back()

      // Navigating to the prefetch: true page should not trigger a new request and should immediately render the content
      await (await element(browser, "[href='/search-params']")).click()
      expect(rscRequests.has('/search-params')).toBe(false)
      await expect(await element(browser, '#params', 10_000)).toHaveText('{}')
    })

    // /search-params?id=1 (full) to /search-params?id=2 (missing)
    // navigation will use loading from the full prefetch
    test('should re-use loading from "full" prefetch for param-full URL when navigating to param-full route', async ({
      browser,
    }) => {
      const rscRequests = createRscRequestTracker()

      let interceptRequests = false
      await openPage(browser, next, '/onclick-navs/version-3', {
        beforePageLoad(page) {
          page.route('**/search-params*', async (route) => {
            if (!interceptRequests) {
              return route.continue()
            }

            const request = route.request()
            const headers = request.headers()
            const url = new URL(request.url())
            const promiseKey =
              url.pathname + (url.searchParams.has('id') ? `?id=${url.searchParams.get('id')}` : '')

            if (headers['rsc'] === '1' && !headers['next-router-prefetch']) {
              // Create a promise that will be resolved by the later test code
              let resolvePromise: () => void
              const promise = new Promise<void>((res) => {
                resolvePromise = res
              })

              rscRequests.register(promiseKey, {
                resolve: async () => {
                  await route.continue()
                  // wait a moment to ensure the response is received
                  await new Promise((res) => setTimeout(res, 500))
                  resolvePromise()
                },
              })

              // Await the promise to effectively stall the request
              await promise
            } else {
              await route.continue()
            }
          })
        },
      })

      await waitForIdleNetwork()
      interceptRequests = true

      // The button will trigger a router.push to the search-params?id=2 route
      // we use a button to ensure there was no automatic prefetching of this URL
      await (await element(browser, 'button')).click()

      // We expect to click it and immediately see a loading state
      await expect(await element(browser, '#loading')).toHaveText('Loading...')

      // We only resolve the dynamic request after we've confirmed loading exists,
      // to avoid a race where the dynamic request handles the loading state instead.
      const dynamicRequest = await rscRequests.waitFor('/search-params?id=2')

      // resolve the promise
      await dynamicRequest.resolve()

      // Confirm the params are correct
      await expect(await element(browser, '#params', 10_000)).toHaveText('{"id":"2"}')

      await browser.back()

      // Navigating to the prefetch: true page should not trigger a new request and should immediately render the content
      await (await element(browser, "[href='/search-params?id=1']")).click()
      expect(rscRequests.has('/search-params?id=1')).toBe(false)
      await expect(await element(browser, '#params', 10_000)).toHaveText('{"id":"1"}')
    })
  }
})
