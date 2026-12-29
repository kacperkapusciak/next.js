// Ported from test/e2e/next-form/default/next-form-prefetch.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import {
  NEXT_ROUTER_PREFETCH_HEADER,
  NEXT_RSC_UNION_QUERY,
  RSC_HEADER,
} from 'next/dist/client/components/app-router-headers.js'
import { waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'

// prefetching is disabled in dev.
test.describe(
  'app dir - form prefetching',
  { skip: isNextDev && 'prefetching is disabled in dev' },
  () => {
    const next = createNextApp({
      source: 'test/e2e/next-form/default/next-form-prefetch.test.ts',
      setup: {
        nextConfig: {
          typescript: {
            ignoreBuildErrors: true,
          },
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test("should prefetch a loading state for the form's target", async ({ browser }) => {
      const interceptor = new RequestInterceptor({
        pattern: '**/search*',
        requestFilter: async (request) => {
          // only capture RSC requests that *aren't* prefetches
          const headers = await request.allHeaders()
          const isRSC = headers[RSC_HEADER] === '1'
          const isPrefetch = !!headers[NEXT_ROUTER_PREFETCH_HEADER]
          return isRSC && !isPrefetch
        },
        log: true,
      })

      await openPage(browser, next, '/forms/basic', {
        beforePageLoad: interceptor.beforePageLoad,
      })

      await waitForIdleNetwork()
      interceptor.start()

      const searchInput = browser.locator('input[name="query"]')
      const query = 'my search'
      await searchInput.fill(query)

      const submitButton = browser.locator('[type="submit"]')
      await submitButton.click()

      const targetHref = '/search?' + new URLSearchParams({ query })

      // we're blocking requests, so the navigation won't go through,
      // but we should still see the prefetched loading state
      await expect(browser.locator('#loading')).toHaveText('Loading...', { timeout: 10_000 })

      // We only resolve the dynamic request after we've confirmed loading exists,
      // to avoid a race where the dynamic request handles the loading state instead.
      const navigationRequest = interceptor.pendingRequests.get(targetHref)
      expect(navigationRequest).toBeDefined()
      // allow the navigation to continue
      await navigationRequest!.resolve()

      await expect(browser.locator('#search-results')).toContainText(`query: "${query}"`, {
        timeout: 10_000,
      })
    })

    test('should not prefetch when prefetch is set to false`', async ({ browser }) => {
      const interceptor = new RequestInterceptor({
        pattern: '**/search*',
        requestFilter: async (request) => {
          // capture all RSC requests, prefetch or not
          const headers = await request.allHeaders()
          const isRSC = headers[RSC_HEADER] === '1'
          return isRSC
        },
        log: true,
      })

      interceptor.start()

      await openPage(browser, next, '/forms/prefetch-false', {
        beforePageLoad: interceptor.beforePageLoad,
      })

      await waitForIdleNetwork()

      // no prefetches should have been captured
      expect(interceptor.pendingRequests.size).toBe(0)

      const searchInput = browser.locator('input[name="query"]')
      const query = 'my search'
      await searchInput.fill(query)

      const submitButton = browser.locator('[type="submit"]')
      await submitButton.click()

      const targetHref = '/search?' + new URLSearchParams({ query })

      // wait for the pending request to appear
      await expect
        .poll(() => interceptor.pendingRequests.has(targetHref), { timeout: 3_000, interval: 100 })
        .toBe(true)
      const navigationRequest = interceptor.pendingRequests.get(targetHref)

      // the loading state should not be visible, because we didn't prefetch it
      expect(await browser.locator('#loading').count()).toBe(0)

      // allow the navigation to continue
      void navigationRequest!.resolve()

      // now, the loading state should stream in dynamically
      await expect(browser.locator('#loading')).toHaveText('Loading...', { timeout: 10_000 })

      await expect(browser.locator('#search-results')).toContainText(`query: "${query}"`, {
        timeout: 10_000,
      })
    })
  }
)

// =====================================================================

type PlaywrightRoutePattern = Parameters<LivePage['route']>[0]
type PlaywrightRouteHandler = Parameters<LivePage['route']>[1]
type PlaywrightRouteOptions = Parameters<LivePage['route']>[2]
type PlaywrightRequest = ReturnType<Parameters<PlaywrightRouteHandler>[0]['request']>
type BeforePageLoadFn = (page: LivePage) => void | Promise<void>

type RequestInterceptorOptions = {
  pattern: PlaywrightRoutePattern
  requestFilter?: (request: PlaywrightRequest) => boolean | Promise<boolean>
  timeout?: number
  log?: boolean
  routeOptions?: PlaywrightRouteOptions
}

type InterceptedRequest = {
  request: PlaywrightRequest
  resolve(): Promise<void>
}

class RequestInterceptor {
  pendingRequests: Map<string, InterceptedRequest> = new Map()
  isEnabled = false
  constructor(private opts: RequestInterceptorOptions) {}

  private getRequestKey(request: PlaywrightRequest) {
    // could cause issues for a generic util,
    // but it's fine for the purposes of intercepting navigations.
    // if we wanted this to be more generic, we could expose a `getRequest(...)` method
    // to allow partial matching (e.g. by pathname + search only)
    const url = new URL(request.url())
    url.searchParams.delete(NEXT_RSC_UNION_QUERY)
    return url.pathname + url.search
  }

  start() {
    this.isEnabled = true
  }

  stop() {
    this.isEnabled = false
  }

  beforePageLoad: BeforePageLoadFn = (page) => {
    const { opts } = this
    page.route(
      opts.pattern,
      async (route, request) => {
        if (!this.isEnabled) {
          return route.continue()
        }

        const shouldIntercept = opts.requestFilter ? opts.requestFilter(request) : true

        const url = request.url()

        if (!shouldIntercept) {
          if (opts.log) {
            console.log('[interceptor] not intercepting:', url)
          }
          return route.continue()
        }

        const requestKey = this.getRequestKey(request)

        if (opts.log) {
          console.log('[interceptor] intercepting request:', url, `(key: ${requestKey})`)
        }

        if (this.pendingRequests.has(requestKey)) {
          throw new Error(
            `Interceptor received duplicate request (key: ${JSON.stringify(requestKey)}, url: ${JSON.stringify(url)})`
          )
        }

        // Create a promise that will be resolved by the later test code
        const blocked = promiseWithResolvers<void>()

        this.pendingRequests.set(requestKey, {
          request,
          resolve: async () => {
            if (opts.log) {
              console.log('[interceptor] resolving intercepted request:', url)
            }
            this.pendingRequests.delete(requestKey)
            await route.continue()
            // wait a moment to ensure the response is received
            await new Promise((res) => setTimeout(res, 500))
            blocked.resolve()
          },
        })

        // Await the promise to effectively stall the request
        const timeout = opts.timeout ?? 5000
        await Promise.race([
          blocked.promise,
          timeoutPromise(
            opts.timeout ?? 5000,
            `Intercepted request for '${url}' was not resolved within ${timeout}ms`
          ),
        ])
      },
      opts.routeOptions
    )
  }
}

function promiseWithResolvers<T>() {
  let resolve: (value: T) => void = undefined!
  let reject: (error: unknown) => void = undefined!
  const promise = new Promise<T>((_resolve, _reject) => {
    resolve = _resolve
    reject = _reject
  })
  return { promise, resolve, reject }
}

function timeoutPromise(duration: number, message = 'Timeout') {
  return new Promise<never>((_, reject) =>
    AbortSignal.timeout(duration).addEventListener('abort', () => reject(new Error(message)))
  )
}
