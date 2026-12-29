import { setTimeout } from 'node:timers/promises'
import { format, stripVTControlCharacters } from 'node:util'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { gate } from '../../../../support/gate.ts'
import { livePage } from '../../../../support/live-page.ts'
import {
  createNextApp,
  isNextDev,
  isTurbopack,
  type NextApp,
} from '../../../../support/next-app.ts'
import { browserLogs, browserLogsWithArgs, openPage } from '../../../../support/open.ts'
import { loadRepoHelper, overlay } from '../../../../support/overlay.ts'
import { assertNoConsoleErrors } from '../console-errors.util.ts'
import { element } from '../element.util.ts'

// Ports the source folder's `../use-cache-test-utils.ts`.

type ResumeDataCacheModule =
  typeof import('../../../../../packages/next/dist/server/resume-data-cache/resume-data-cache.d.ts')
type PrerenderManifest =
  import('../../../../../packages/next/dist/build/index.d.ts').PrerenderManifest

/** `elementByCss(selector).text()`: one read. Pass 10 s for `waitForElementByCss()`. */
async function readText(browser: Browser, selector: string, timeout?: number) {
  return (await (await element(browser, selector, timeout)).textContent()) ?? ''
}

/** The first match, visible or not: the old wrapper's default for metadata tags. */
async function attachedElement(browser: Browser, selector: string) {
  const locator = browser.locator(selector).first()
  await locator.waitFor({ state: 'attached', timeout: 5_000 })
  return locator
}

async function attachedAttribute(browser: Browser, selector: string, name: string) {
  return (await (await attachedElement(browser, selector)).getAttribute(name)) ?? ''
}

/** `elementByCss('head title', { state: 'attached' }).text()` */
async function titleText(browser: Browser) {
  await attachedElement(browser, 'head title')
  return browser.evaluate(() => document.querySelector('head title')!.textContent ?? '')
}

/**
 * How long a `retry()` that reloads can take. The old helper let the last try
 * finish, where `toPass()` cuts it off, and a reload in dev takes seconds.
 */
const reloadRetryTimeout = 3_000 + 10_000

/** `retry()`: a try every 500 ms for 3 s. */
function retry(block: () => Promise<void>, timeout = 3_000) {
  return expect(block).toPass({ timeout, intervals: [500] })
}

async function render(next: NextApp, pathname: string) {
  return (await fetch(next.url + pathname)).text()
}

async function render$(next: NextApp, pathname: string) {
  return cheerio.load(await render(next, pathname))
}

/** `toBeDateString()` */
function expectDateString(value: string) {
  expect(Date.parse(value)).not.toBe(NaN)
}

/** `toIncludeRepeated()`, which compiles its argument as a regular expression too. */
function expectRepeated(text: string, pattern: string, times: number) {
  expect(text.match(new RegExp(pattern, 'g')) ?? []).toHaveLength(times)
}

const GENERIC_RSC_ERROR =
  'Minified React error #441; visit https://react.dev/errors/441 for the full message or use the non-minified dev environment for full errors and additional helpful warnings.'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

interface UseCacheTestContext {
  next: NextApp
  isNextDev: boolean
  isNextStart: boolean
  isNextDeploy: boolean
  isTurbopack: boolean
  isRspack: boolean
}

// Only Webpack dev needs the extra shards. Keep sharing builds in start mode.
function isWebpackDev(ctx: UseCacheTestContext) {
  return ctx.isNextDev && !ctx.isTurbopack && !ctx.isRspack
}

const registerTests = {
  'cache-and-revalidation': (ctx: UseCacheTestContext, withCacheComponents: boolean) => {
    registerCacheTests(ctx, withCacheComponents)
    if (!isWebpackDev(ctx)) {
      registerRevalidationTests(ctx, withCacheComponents)
    }
  },
  revalidation: registerRevalidationTests,
  'server-actions-and-fetch': (ctx: UseCacheTestContext, withCacheComponents: boolean) => {
    registerServerActionsAndFetchTests(ctx)
    if (!isWebpackDev(ctx)) {
      registerDraftModeAndDiagnosticsTests(ctx, withCacheComponents)
    }
  },
  'draft-mode-and-diagnostics': registerDraftModeAndDiagnosticsTests,
  'metadata-and-deduplication': (ctx: UseCacheTestContext, withCacheComponents: boolean) => {
    registerMetadataTests(ctx, withCacheComponents)
    registerDeduplicationTests(ctx)
  },
  'metadata-partial': (ctx: UseCacheTestContext, withCacheComponents: boolean) => {
    registerMetadataTests(ctx, withCacheComponents)
    // Webpack dev runs deduplication in its own file. Reuse the build elsewhere.
    if (!isWebpackDev(ctx)) {
      registerDeduplicationTests(ctx)
    }
  },
  deduplication: registerDeduplicationTests,
}

interface UseCacheOptions {
  source: string
  group: keyof typeof registerTests
  /** `process.env` the source sets at the top of the file. */
  hostEnv?: Record<string, string>
}

export function registerUseCacheTests({ source, group, hostEnv = {} }: UseCacheOptions) {
  const withCacheComponents =
    (hostEnv.__NEXT_CACHE_COMPONENTS ?? process.env.__NEXT_CACHE_COMPONENTS) === 'true'
  const next = createNextApp({ source, hostEnv })
  const ctx: UseCacheTestContext = {
    next,
    isNextDev,
    isNextStart: !isNextDev && !isNextDeploy,
    isNextDeploy,
    isTurbopack,
    isRspack: Boolean(process.env.NEXT_RSPACK),
  }

  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let cliOutputLength: number

  test.beforeEach(async () => {
    cliOutputLength = (await next.get<string>('cliOutput')).length
  })

  test.afterEach(async () => {
    expect((await next.get<string>('cliOutput')).slice(cliOutputLength)).not.toContain(
      'unhandledRejection'
    )
  })

  registerTests[group](ctx, withCacheComponents)
}

function registerCacheTests(
  { next, isNextDeploy }: UseCacheTestContext,
  withCacheComponents: boolean
) {
  test('should warn that the `experimental.useCache` config option is deprecated', async () => {
    // The fixture enables `experimental.useCache`, so the warning is emitted
    // when the server loads the config, shortly after it reports readiness.
    // Which of the two variants is printed depends on whether `cacheComponents`
    // already enables the directive.
    await retry(async () => {
      expect(stripVTControlCharacters(await next.get<string>('cliOutput'))).toContain(
        withCacheComponents
          ? '`experimental.useCache` is no longer needed, because `cacheComponents` already enables the `"use cache"` directive. You can remove it from next.config.js.'
          : '`experimental.useCache` is deprecated. Please use the top-level `cacheComponents` option instead in next.config.js.'
      )
    })
  })

  test('should cache results', async ({ browser }) => {
    await openPage(browser, next, `/?n=1`)
    expect(await readText(browser, '#x', 10_000)).toBe('1')
    const random1a = await readText(browser, '#y', 10_000)

    await openPage(browser, next, `/?n=2`, { waitHydration: false })
    expect(await readText(browser, '#x', 10_000)).toBe('2')
    const random2 = await readText(browser, '#y', 10_000)

    await openPage(browser, next, `/?n=1&unrelated`, { waitHydration: false })
    expect(await readText(browser, '#x', 10_000)).toBe('1')
    const random1b = await readText(browser, '#y', 10_000)

    // The two navigations to n=1 should use a cached value.
    expect(random1a).toBe(random1b)

    // The navigation to n=2 should be some other random value.
    expect(random1a).not.toBe(random2)

    // Client component should have rendered.
    expect(await readText(browser, '#z', 10_000)).toBe('foo')

    // Client component child should have rendered but not invalidated the cache.
    expect(await readText(browser, '#r', 10_000)).toContain('rnd')
  })

  test('should cache results custom handler', async ({ browser }) => {
    await openPage(browser, next, `/custom-handler?n=1`)
    expect(await readText(browser, '#x', 10_000)).toBe('1')
    const random1a = await readText(browser, '#y', 10_000)

    await openPage(browser, next, `/custom-handler?n=2`, { waitHydration: false })
    expect(await readText(browser, '#x', 10_000)).toBe('2')
    const random2 = await readText(browser, '#y', 10_000)

    await openPage(browser, next, `/custom-handler?n=1&unrelated`, { waitHydration: false })
    expect(await readText(browser, '#x', 10_000)).toBe('1')
    const random1b = await readText(browser, '#y', 10_000)

    // The two navigations to n=1 should use a cached value.
    expect(random1a).toBe(random1b)

    // The navigation to n=2 should be some other random value.
    expect(random1a).not.toBe(random2)

    // Client component child should have rendered but not invalidated the cache.
    expect(await readText(browser, '#r', 10_000)).toContain('rnd')
  })

  test('should cache complex args', async ({ browser }) => {
    // Use two bytes that can't be encoded as UTF-8 to ensure serialization works.
    await openPage(browser, next, '/complex-args?n=a1')
    const a1a = await readText(browser, '#x', 10_000)
    expect(a1a.slice(0, 2)).toBe('a1')

    await openPage(browser, next, '/complex-args?n=e2', { waitHydration: false })
    const e2a = await readText(browser, '#x', 10_000)
    expect(e2a.slice(0, 2)).toBe('e2')

    expect(a1a).not.toBe(e2a)

    await openPage(browser, next, '/complex-args?n=a1', { waitHydration: false })
    const a1b = await readText(browser, '#x', 10_000)
    expect(a1b.slice(0, 2)).toBe('a1')

    await openPage(browser, next, '/complex-args?n=e2', { waitHydration: false })
    const e2b = await readText(browser, '#x', 10_000)
    expect(e2b.slice(0, 2)).toBe('e2')

    // The two navigations to n=1 should use a cached value.
    expect(a1a).toBe(a1b)
    expect(e2a).toBe(e2b)
  })

  test('should dedupe with react cache inside "use cache"', async ({ browser }) => {
    await openPage(browser, next, '/react-cache')
    const a = await readText(browser, '#a', 10_000)
    const b = await readText(browser, '#b', 10_000)
    expect(a).toBe(b)
  })

  test('should return the same object reference for multiple invocations', async ({ browser }) => {
    await openPage(browser, next, '/referential-equality')
    expect(await readText(browser, '#same-arg')).toBe('true')
    expect(await readText(browser, '#different-args')).toBe('true')
    expect(await readText(browser, '#same-bound-arg')).toBe('true')
    expect(await readText(browser, '#different-bound-args')).toBe('true')
  })

  test('should dedupe cached data in the RSC payload', async () => {
    const text = await fetch(next.url + '/rsc-payload').then((response) => response.text())

    // The cached data is passed to two client components, but should appear
    // only once in the RSC payload that's included in the HTML document.
    expectRepeated(text, '{\\\\"data\\\\":{\\\\"hello\\\\":\\\\"world\\\\"}', 1)
  })

  test('should cache results in route handlers', async () => {
    const response = await fetch(next.url + '/api')
    const { rand1, rand2 } = await response.json()

    expect(rand1).toEqual(rand2)
  })

  test('should revalidate before redirecting in a route handler', async () => {
    const initialValues = await fetch(next.url + '/api').then((res) => res.json())

    const values = await fetch(next.url + '/api/revalidate-redirect').then((res) => res.json())

    if (isNextDeploy) {
      try {
        expect(values).not.toEqual(initialValues)
      } catch {
        // When deployed, we currently don't have a strong guarantee that the
        // revalidations are propagated fully (as we do for redirecting server
        // actions). This is because, for route handlers, the redirect occurs
        // client-side, which prevents us from using the same technique as for
        // server actions, which involves sending a revalidate token as a
        // request header. This token must not leak to the client. However,
        // eventually the revalidation will be propagated, and a refresh should
        // show fresh data.
        await retry(async () => {
          const refreshedValues = await fetch(next.url + '/api').then((res) => res.json())

          expect(refreshedValues).not.toEqual(initialValues)
        })
      }
    } else {
      expect(values).not.toEqual(initialValues)
    }
  })

  test('should cache results for cached functions imported from client components', async ({
    browser,
  }) => {
    await openPage(browser, next, '/imported-from-client')
    expect(await readText(browser, 'p')).toBe('0 0 0')
    await browser.locator('#submit-button').first().click()

    let threeRandomValues: string

    await retry(async () => {
      threeRandomValues = await readText(browser, 'p')
      expect(threeRandomValues).toMatch(/\d\.\d+ \d\.\d+/)
    })

    await browser.locator('#reset-button').first().click()
    await retry(async () => {
      expect(await readText(browser, 'p')).toBe('0 0 0')
    })

    await browser.locator('#submit-button').first().click()

    await retry(async () => {
      expect(await readText(browser, 'p')).toBe(threeRandomValues)
    })
  })

  test('should cache results for cached functions passed to client components', async ({
    browser,
  }) => {
    await openPage(browser, next, '/passed-to-client')
    expect(await readText(browser, 'p')).toBe('0 0 0')
    await browser.locator('#submit-button').first().click()

    let threeRandomValues: string

    await retry(async () => {
      threeRandomValues = await readText(browser, 'p')
      expect(threeRandomValues).toMatch(/100\.\d+ 100\.\d+ 100\.\d+/)
    })

    await browser.locator('#reset-button').first().click()
    await retry(async () => {
      expect(await readText(browser, 'p')).toBe('0 0 0')
    })

    await browser.locator('#submit-button').first().click()

    await retry(async () => {
      expect(await readText(browser, 'p')).toBe(threeRandomValues)
    })
  })
}

function registerRevalidationTests(
  { next, isNextDev, isNextStart }: UseCacheTestContext,
  withCacheComponents: boolean
) {
  test('should update after revalidateTag correctly', async ({ browser }) => {
    await openPage(browser, next, '/cache-tag')
    const initial = await readText(browser, '#a')

    if (!isNextDev) {
      // Bust the ISR cache first, to populate the in-memory cache for the
      // subsequent revalidateTag calls.
      await browser.locator('#revalidate-path').first().click()
      await retry(async () => {
        expect(await readText(browser, '#a')).not.toBe(initial)
      })
    }

    let valueA = await readText(browser, '#a')
    let valueB = await readText(browser, '#b')
    let valueF1 = await readText(browser, '#f1')
    let valueF2 = await readText(browser, '#f2')
    let valueR1 = await readText(browser, '#r1')
    let valueR2 = await readText(browser, '#r2')

    await browser.locator('#revalidate-a').first().click()
    await retry(async () => {
      expect(await readText(browser, '#a')).not.toBe(valueA)
      expect(await readText(browser, '#b')).toBe(valueB)
      expect(await readText(browser, '#f1')).toBe(valueF1)
      expect(await readText(browser, '#f2')).toBe(valueF2)
      expect(await readText(browser, '#r1')).toBe(valueR1)
      expect(await readText(browser, '#r2')).toBe(valueR2)
    })

    valueA = await readText(browser, '#a')

    await browser.locator('#revalidate-b').first().click()
    await retry(async () => {
      expect(await readText(browser, '#a')).toBe(valueA)
      expect(await readText(browser, '#b')).not.toBe(valueB)
      expect(await readText(browser, '#f1')).toBe(valueF1)
      expect(await readText(browser, '#f2')).toBe(valueF2)
      expect(await readText(browser, '#r1')).toBe(valueR1)
      expect(await readText(browser, '#r2')).toBe(valueR2)
    })

    valueB = await readText(browser, '#b')

    await browser.locator('#revalidate-c').first().click()
    await retry(async () => {
      expect(await readText(browser, '#a')).not.toBe(valueA)
      expect(await readText(browser, '#b')).not.toBe(valueB)
      expect(await readText(browser, '#f1')).not.toBe(valueF1)
      expect(await readText(browser, '#f2')).toBe(valueF2)
      expect(await readText(browser, '#r1')).not.toBe(valueR1)
      expect(await readText(browser, '#r2')).toBe(valueR2)
    })

    valueA = await readText(browser, '#a')
    valueB = await readText(browser, '#b')
    valueF1 = await readText(browser, '#f1')
    valueR1 = await readText(browser, '#r1')

    await browser.locator('#revalidate-f').first().click()
    await retry(async () => {
      expect(await readText(browser, '#a')).toBe(valueA)
      expect(await readText(browser, '#b')).toBe(valueB)
      expect(await readText(browser, '#f1')).not.toBe(valueF1)
      expect(await readText(browser, '#f2')).toBe(valueF2)
      expect(await readText(browser, '#r1')).toBe(valueR1)
      expect(await readText(browser, '#r2')).toBe(valueR2)
    })

    valueF1 = await readText(browser, '#f1')

    await browser.locator('#revalidate-r').first().click()
    await retry(async () => {
      expect(await readText(browser, '#a')).toBe(valueA)
      expect(await readText(browser, '#b')).toBe(valueB)
      expect(await readText(browser, '#f1')).toBe(valueF1)
      expect(await readText(browser, '#f2')).toBe(valueF2)
      expect(await readText(browser, '#r1')).not.toBe(valueR1)
      expect(await readText(browser, '#r2')).toBe(valueR2)
    })

    valueR1 = await readText(browser, '#r1')

    await browser.locator('#revalidate-path').first().click()
    await retry(async () => {
      expect(await readText(browser, '#a')).not.toBe(valueA)
      expect(await readText(browser, '#b')).not.toBe(valueB)
      expect(await readText(browser, '#f1')).not.toBe(valueF1)
      expect(await readText(browser, '#f2')).not.toBe(valueF2)
      expect(await readText(browser, '#r1')).not.toBe(valueR1)
      expect(await readText(browser, '#r2')).not.toBe(valueR2)
    })
  })

  test('should revalidate caches after redirect', async ({ browser }) => {
    await openPage(browser, next, '/revalidate-and-redirect')
    const valueA = await readText(browser, '#a')
    const valueB = await readText(browser, '#b')

    expect(valueA).toBe(valueB)

    await browser.locator('a[href="/revalidate-and-redirect/redirect"]').first().click()

    await browser.locator('#revalidate-tag-redirect').first().click()

    const newValueA = await readText(browser, '#a')
    const newValueB = await readText(browser, '#b')

    expect(newValueA).toBe(newValueB)
    expect(newValueA).not.toBe(valueA)
    expect(newValueB).toBe(newValueB)

    await browser.locator('a[href="/revalidate-and-redirect/redirect"]').first().click()
    await browser.locator('#revalidate-path-redirect').first().click()

    const finalValueA = await readText(browser, '#a')
    const finalValueB = await readText(browser, '#b')

    expect(finalValueA).not.toBe(newValueA)
    expect(finalValueB).not.toBe(newValueB)
    expect(finalValueB).toBe(finalValueB)
  })

  test('should reach a "use cache" rendered after a stale unstable_cache', async ({ browser }) => {
    // Regression test: when an `unstable_cache` lookup hits a stale entry and
    // foreground-awaits its recompute, a downstream `'use cache'` invocation
    // rendered after it must still be reached during the prospective prerender
    // phase so its RDC entry is populated. Otherwise the final phase throws
    // "Unexpected cache miss after cache warming phase during prerendering" and
    // the response cache fails to write a fresh APP_PAGE entry.
    await openPage(browser, next, '/blocked-by-unstable-cache')
    const initialUnstable = await readText(browser, '#unstable-time')
    const initialCached = await readText(browser, '#cached-time')
    expectDateString(initialUnstable)
    expectDateString(initialCached)

    // Revalidate the unstable_cache entry so the next render foreground-awaits
    // the recompute.
    await browser.locator('#revalidate').first().click()

    // After revalidation, the next render must succeed and produce a fresh
    // unstable-time. If the prospective prerender's `cacheSignal` resolves
    // `cacheReady` before `<Cached />` is reached, the final phase throws and
    // the background revalidation never writes a new APP_PAGE entry, so the
    // unstable-time stays at its initial value forever.
    //
    // With stale-while-revalidate, the first request after the revalidation
    // can serve the stale value while it recomputes in the background, so poll
    // the server-rendered HTML. A full browser reload in dev can use the whole
    // retry window before a later request has a chance to observe the refresh.
    await retry(async () => {
      const $ = await render$(next, '/blocked-by-unstable-cache')
      const after = $('#unstable-time')
      expect(after).toHaveLength(1)
      expect(after.text()).not.toBe(initialUnstable)
    })

    // The cache has settled, so a browser reload now sees the refreshed value.
    await browser.reload()
    expect(await readText(browser, '#unstable-time')).not.toBe(initialUnstable)
  })

  test('should revalidate caches nested in unstable_cache', async ({ browser }) => {
    await openPage(browser, next, '/nested-in-unstable-cache')
    const initial = await readText(browser, 'p')

    if (!isNextDev) {
      // Bust the ISR cache first to populate the "use cache" in-memory cache for
      // the subsequent revalidations.
      await browser.locator('button').first().click()

      await retry(async () => {
        expect(await readText(browser, 'p')).not.toBe(initial)
      })
    }

    const value = await readText(browser, 'p')

    await browser.reload()
    expect(await readText(browser, 'p')).toBe(value)

    await browser.locator('button').first().click()

    await retry(async () => {
      expect(await readText(browser, 'p')).not.toBe(value)
    })
  })

  test('should refresh a stale cache before storing it in an outer cache', async ({ browser }) => {
    await openPage(browser, next, '/cache-consumer-foreground-revalidate/first')
    const firstValue = await readText(browser, '#inner-value')

    const response = await fetch(next.url + '/api/revalidate-cache-consumer', {
      method: 'POST',
    })
    expect(response.status).toBe(204)

    // Use a different outer key to force a cache miss. Because that outer
    // scope will cache what it consumes, it must wait for the stale inner
    // entry to revalidate instead of persisting the stale value.
    await openPage(browser, next, '/cache-consumer-foreground-revalidate/second', {
      waitHydration: false,
    })
    const secondValue = await readText(browser, '#inner-value')

    expect(secondValue).not.toBe(firstValue)
  })

  test('should revalidate caches during on-demand revalidation', async ({ browser }) => {
    await openPage(browser, next, '/on-demand-revalidate')
    const initial = await readText(browser, '#value')

    if (!isNextDev) {
      // Bust the ISR cache first to populate the "use cache" in-memory cache
      // for the subsequent on-demand revalidation.
      await browser.locator('#revalidate-path').first().click()

      await retry(async () => {
        expect(await readText(browser, '#value')).not.toBe(initial)
      })
    }

    const value = await readText(browser, '#value')

    await browser.locator('#revalidate-api-route').first().click()
    await element(browser, '#revalidate-api-route:enabled', 10_000)

    await retry(async () => {
      await browser.reload()
      expect(await readText(browser, '#value')).not.toBe(value)
    }, reloadRetryTimeout)
  })

  test('should not use stale caches in server actions that have revalidated', async ({
    browser,
  }) => {
    await openPage(browser, next, '/revalidate-and-use')
    const useCacheValue1 = await readText(browser, '#use-cache-value-1')
    const useCacheValue2 = await readText(browser, '#use-cache-value-2')
    const fetchedValue = await readText(browser, '#fetched-value')

    expect(useCacheValue1).toEqual(useCacheValue2)

    await browser.locator('#revalidate-tag').first().click()
    await element(browser, '#revalidate-tag:enabled', 10_000)

    const useCacheValueBeforeRevalidation = await readText(browser, '#use-cache-value-1')
    const useCacheValueAfterRevalidation = await readText(browser, '#use-cache-value-2')
    const newFetchedValue = await readText(browser, '#fetched-value')

    expect(useCacheValueBeforeRevalidation).toBe(useCacheValue1)
    expect(useCacheValueBeforeRevalidation).toBe(useCacheValue2)
    expect(useCacheValueBeforeRevalidation).not.toBe(useCacheValueAfterRevalidation)
    expect(newFetchedValue).not.toBe(fetchedValue)

    await browser.locator('#revalidate-path').first().click()
    await element(browser, '#revalidate-path:enabled', 10_000)

    expect(await readText(browser, '#use-cache-value-1')).not.toBe(useCacheValueBeforeRevalidation)
    expect(await readText(browser, '#use-cache-value-2')).not.toBe(useCacheValueAfterRevalidation)
    expect(await readText(browser, '#use-cache-value-1')).not.toBe(
      await readText(browser, '#use-cache-value-2')
    )
    expect(await readText(browser, '#fetched-value')).not.toBe(newFetchedValue)
  })

  if (isNextStart) {
    test('should prerender fully cacheable pages as static HTML', async () => {
      const prerenderManifest = JSON.parse(
        await next.call<string>('readFile', '.next/prerender-manifest.json')
      ) as PrerenderManifest

      let prerenderedRoutes = Object.entries(prerenderManifest.routes)

      if (withCacheComponents) {
        // For the purpose of this test we don't consider an incomplete shell.
        const complete: typeof prerenderedRoutes = []
        for (const entry of prerenderedRoutes) {
          const [pathname, route] = entry
          const filename = pathname.replace(/^\//, '').replace(/^$/, 'index')

          // A prerendered route handler does not have a dataRoute (i.e. RSC).
          if (
            !route.dataRoute ||
            (await next.call<string>('readFile', `.next/server/app/${filename}.html`)).endsWith(
              '</html>'
            )
          ) {
            complete.push(entry)
          }
        }
        prerenderedRoutes = complete
      }

      const prerenderedRouteKeys = prerenderedRoutes.map(([routeKey]) => routeKey).sort()

      expect(prerenderedRouteKeys).toEqual(
        [
          '/_not-found',
          // [id] route, first entry in generateStaticParams
          expect.stringMatching(/\/a\d/),
          withCacheComponents && '/api',
          // api/[id] route handler using generateStaticParams with 'use cache' from node_modules
          expect.stringMatching(/\/api\/\d/),
          // [id] route, second entry in generateStaticParams
          expect.stringMatching(/\/b\d/),
          '/blocked-by-unstable-cache',
          '/cache-fetch',
          '/cache-fetch-no-store',
          '/cache-life',
          // Without cache components this page is fully static. With cache
          // components its non-prefetchable cache becomes a dynamic hole.
          !withCacheComponents && '/cache-life-non-prefetchable',
          '/cache-tag',
          '/directive-in-node-modules/with-handler',
          '/directive-in-node-modules/without-handler',
          '/draft-mode/with-cookies',
          '/draft-mode/without-cookies',
          '/fetch-revalidate',
          '/form',
          '/imported-from-client',
          '/logs',
          '/method-props',
          '/nested-in-unstable-cache',
          '/not-found',
          '/on-demand-revalidate',
          '/passed-to-client',
          '/react-cache',
          '/referential-equality',
          '/revalidate-and-redirect/redirect',
          '/revalidate-tag-form-data-no-refresh',
          '/revalidate-tag-no-refresh',
          '/rsc-payload',
          '/static-class-method',
          withCacheComponents && '/unhandled-promise-regression',
          '/use-action-state',
          '/use-action-state-separate-export',
          '/with-server-action',
        ].filter(Boolean)
      )
    })

    test('should match the expected revalidate and expire configs on the prerender manifest', async () => {
      const { version, routes } = JSON.parse(
        await next.call<string>('readFile', '.next/prerender-manifest.json')
      ) as PrerenderManifest

      expect(version).toBe(4)

      // custom cache life profile "frequent"
      expect(routes['/cache-life'].initialRevalidateSeconds).toBe(100)
      expect(routes['/cache-life'].initialExpireSeconds).toBe(300)

      if (withCacheComponents) {
        expect(routes['/cache-life-non-prerenderable'].initialRevalidateSeconds).toBe(100)
        expect(routes['/cache-life-non-prerenderable'].initialExpireSeconds).toBe(300)
      }

      // default expireTime
      expect(routes['/cache-fetch'].initialExpireSeconds).toBe(31536000)

      // The revalidate config from the fetch call should lower the revalidate
      // config for the page.
      expect(routes['/cache-tag'].initialRevalidateSeconds).toBe(42)
    })

    test('should match the expected stale config in the page header', async () => {
      const cacheLifeMeta = JSON.parse(
        await next.call<string>('readFile', '.next/server/app/cache-life.meta')
      )
      expect(cacheLifeMeta.headers['x-nextjs-stale-time']).toBe('30')

      if (withCacheComponents) {
        const cacheLifeWithDynamicMeta = JSON.parse(
          await next.call<string>('readFile', '.next/server/app/cache-life-non-prerenderable.meta')
        )
        expect(cacheLifeWithDynamicMeta.headers['x-nextjs-stale-time']).toBe('30')
      }
    })

    test('should send an SWR cache-control header based on the revalidate and expire values', async () => {
      let response = await fetch(next.url + '/cache-life')

      expect(response.headers.get('cache-control')).toBe(
        // revalidate is set to 100, expire is set to 300 => SWR 200
        's-maxage=100, stale-while-revalidate=200'
      )

      response = await fetch(next.url + '/cache-fetch')

      expect(response.headers.get('cache-control')).toBe(
        // revalidate is set to 900, expire is one year (31536000, default
        // expireTime) => SWR 31535100
        's-maxage=900, stale-while-revalidate=31535100'
      )
    })

    if (withCacheComponents) {
      test('should omit non-prerenderable caches from prerendered shells', async ({ browser }) => {
        const cacheValues = {
          prerenderable: /(?<!non-)prerenderable: \d+/,
          'non-prerenderable': /non-prerenderable: \d+/,
        }

        await openPage(browser, next, '/cache-life-non-prerenderable', {
          disableJavaScript: true,
        })

        const html = await browser.evaluate(() => document.documentElement.outerHTML)

        // Both caches should have a consistent value across the HTML document
        // (note: this includes the HTML shell, streamed resume HTML, and the RSC payload)
        expect(getUniqueRegexMatches(html, cacheValues.prerenderable)).toHaveLength(1)
        expect(getUniqueRegexMatches(html, cacheValues['non-prerenderable'])).toHaveLength(1)

        expect(await readText(browser, '#prerenderable')).toMatch(cacheValues.prerenderable)
        // The un-hydrated HTML should be showing a fallback for the non-prerenderable cache.
        expect(await readText(browser, '#non-prerenderable')).toBe('Loading...')
      })

      test('should omit non-prefetchable caches from prerendered shells', async ({ browser }) => {
        const cacheValues = {
          prerenderable: /prerenderable: \d+/,
          'non-prefetchable': /non-prefetchable: \d+/,
        }

        // Disable JS as a hack to see what's included in the static shell
        {
          await openPage(browser, next, '/cache-life-non-prefetchable', {
            disableJavaScript: true,
          })

          const html = await browser.evaluate(() => document.documentElement.outerHTML)

          // Both caches should have a consistent value across the HTML document
          // (note: this includes the HTML shell, streamed resume HTML, and the RSC payload)
          expect(getUniqueRegexMatches(html, cacheValues.prerenderable)).toHaveLength(1)
          expect(getUniqueRegexMatches(html, cacheValues['non-prefetchable'])).toHaveLength(1)

          expect(await readText(browser, '#prerenderable')).toMatch(cacheValues.prerenderable)
          // We expect the non-prefetchable cache to be excluded from the HTML shell,
          // so should showing a suspense fallback
          expect(await readText(browser, '#non-prefetchable')).toBe('Loading...')
        }

        // If we let JS run, we should see the cache's actual value
        // (NOTE: can't enable JS without recreating `browser()`)
        {
          await openPage(browser, next, '/cache-life-non-prefetchable', {
            pushErrorAsConsoleLog: true,
          })
          expect(await readText(browser, '#prerenderable')).toMatch(cacheValues.prerenderable)
          await retry(async () => {
            expect(await readText(browser, '#non-prefetchable')).toMatch(
              cacheValues['non-prefetchable']
            )
          })

          await assertNoConsoleErrors(browser)
        }
      })
    }

    test('should not have hydration errors when resuming a partial shell with non-prerenderable caches', async ({
      browser,
    }) => {
      const cacheValues = {
        prerenderable: /(?<!non-)prerenderable: \d+/,
        'non-prerenderable': /non-prerenderable: \d+/,
      }

      await openPage(browser, next, '/cache-life-non-prerenderable', {
        pushErrorAsConsoleLog: true,
      })

      expect(await readText(browser, '#prerenderable')).toMatch(cacheValues.prerenderable)
      await retry(async () => {
        expect(await readText(browser, '#non-prerenderable')).toMatch(
          cacheValues['non-prerenderable']
        )
      })

      // There should be no hydration errors due to a buildtime date being
      // replaced by a new runtime date.
      await assertNoConsoleErrors(browser)
    })

    test('should propagate unstable_cache tags correctly', async () => {
      const meta = JSON.parse(
        await next.call<string>('readFile', '.next/server/app/cache-tag.meta')
      )
      expect(meta.headers['x-next-cache-tags']).toContain('a,c,b,f,r')
    })
  }
}

function registerServerActionsAndFetchTests({ next, isNextStart }: UseCacheTestContext) {
  test('can reference server actions in "use cache" functions', async ({ browser }) => {
    await openPage(browser, next, '/with-server-action')
    expect(await readText(browser, 'p')).toBe('initial')
    await browser.locator('button').first().click()

    await retry(async () => {
      expect(await readText(browser, 'p')).toBe('result')
    })
  })

  test('should be able to revalidate a page using revalidateTag', async ({ browser }) => {
    await openPage(browser, next, `/form`)
    const time1 = await readText(browser, '#t', 10_000)

    await openPage(browser, next, `/form`, { waitHydration: false })

    const time2 = await readText(browser, '#t', 10_000)

    expect(time1).toBe(time2)

    await browser.locator('#refresh').first().click()

    await retry(async () => {
      const time3 = await readText(browser, '#t', 10_000)
      expect(time3).not.toBe(time2)
    })

    // Reloading again should ideally be the same value but because the Action seeds
    // the cache with real params as the argument it has a different cache key.
    // await openPage(browser, next, `/form?c`, { waitHydration: false })
    // const time4 = await readText(browser, '#t', 10_000)
    // expect(time4).toBe(time3);
  })

  test('should use revalidate config in fetch', async ({ browser }) => {
    await openPage(browser, next, '/fetch-revalidate')

    const initialValue = await readText(browser, '#random')

    // Revalidate is set to 1 second, so after waiting the value should change.
    // The first request after that can serve the stale value while it refetches
    // in the background, so poll the server-rendered HTML. A full browser
    // reload in dev can use the whole retry window before a later request has a
    // chance to observe the refresh.
    await retry(async () => {
      const $ = await render$(next, '/fetch-revalidate')
      const random = $('#random')
      expect(random).toHaveLength(1)
      expect(random.text()).not.toBe(initialValue)
    })

    // The cache has settled, so a browser reload now sees the refreshed value.
    await browser.reload()
    expect(await readText(browser, '#random')).not.toBe(initialValue)
  })

  test('should cache fetch without no-store', async ({ browser }) => {
    await openPage(browser, next, '/cache-fetch')

    const initialValue = await readText(browser, '#random')
    await browser.reload()

    expect(await readText(browser, '#random')).toBe(initialValue)
  })

  test('should override fetch with no-store in use cache properly', async ({ browser }) => {
    await openPage(browser, next, '/cache-fetch-no-store')

    const initialValue = await readText(browser, '#random')
    await browser.reload()

    expect(await readText(browser, '#random')).toBe(initialValue)
  })

  if (isNextStart) {
    // TODO: This is an SSG optimization to share fetch responses during SSG
    // (see #68546). Decide whether we want to keep this feature in the context
    // of "use cache". Alternatively, instead of de-opting entirely, we might
    // want a similar optimization using a build-specific default "use cache"
    // cache handler that utilizes the file system, instead of piggybacking on
    // the incremental cache handler for inner fetches.
    test('should store a fetch response without no-store in the incremental cache handler during build', async () => {
      expect(await next.get<string>('cliOutput')).toContain(
        'cache-handler set fetch cache https://next-data-api-endpoint.vercel.app/api/random'
      )
    })

    // The no-store fetch cache option opts the response out of the SSG
    // optimization to share fetch responses within an export worker.
    test('should not store a fetch response with no-store in the incremental cache handler during build', async () => {
      expect(await next.get<string>('cliOutput')).not.toContain(
        'cache-handler set fetch cache https://next-data-api-endpoint.vercel.app/api/random?no-store'
      )
    })

    // Test for revalidateTag with profile (stale-while-revalidate)
    // This should NOT cause immediate client refresh - only updateTag should do that
    test('should NOT update immediately after revalidateTag with profile (stale-while-revalidate)', async ({
      browser,
    }) => {
      await openPage(browser, next, '/revalidate-tag-no-refresh')
      const initial = await readText(browser, '#random')

      // Click 1: revalidateTag with profile - should NOT cause immediate refresh
      await browser.locator('#revalidate-tag-with-profile').first().click()
      // Wait for the action to complete
      await setTimeout(1000)
      const afterClick1 = await readText(browser, '#random')
      expect(afterClick1).toBe(initial) // No change - stale-while-revalidate

      // Click 2: Same as click 1 - should still show stale data
      await browser.locator('#revalidate-tag-with-profile').first().click()
      await setTimeout(1000)
      const afterClick2 = await readText(browser, '#random')
      expect(afterClick2).toBe(initial) // Still no change

      // Click 3: Same as before - should still show stale data (not data from click 1)
      await browser.locator('#revalidate-tag-with-profile').first().click()
      await setTimeout(1000)
      const afterClick3 = await readText(browser, '#random')
      expect(afterClick3).toBe(initial) // Still no change - no read-your-own-writes

      // The key assertion: after 3 clicks, the value should still be the same
      // This proves revalidateTag with profile does NOT cause read-your-own-writes
      // (Unlike the bug where click 3 would show a different stale value)
    })

    test('should return successful responses for repeated FormData actions after revalidateTag with profile', async ({
      browser,
    }) => {
      await openPage(browser, next, '/revalidate-tag-form-data-no-refresh')
      const initial = await readText(browser, '#random')
      const actionStatuses: number[] = []

      livePage().on('response', (response) => {
        if (response.request().method() === 'POST') {
          actionStatuses.push(response.status())
        }
      })

      for (let click = 1; click <= 3; click++) {
        await browser.locator('#revalidate-tag-with-profile').first().click()
        await retry(async () => expect(actionStatuses).toHaveLength(click))
        expect(await readText(browser, '#random')).toBe(initial)
      }

      expect(actionStatuses).toEqual([200, 200, 200])
    })
  }

  test('should override fetch with cookies/auth in use cache properly', async ({ browser }) => {
    await openPage(browser, next, '/cache-fetch-auth-header')

    const initialValue = await readText(browser, '#random')
    await browser.reload()

    expect(await readText(browser, '#random')).toBe(initialValue)
  })

  test('works with useActionState if previousState parameter is not used in "use cache" function', async ({
    browser,
  }) => {
    await openPage(browser, next, '/use-action-state')

    let value = await readText(browser, 'p')
    expect(value).toBe('-1')

    await browser.locator('button').first().click()

    await retry(async () => {
      value = await readText(browser, 'p')
      expect(value).toMatch(/\d\.\d+/)
    })

    await browser.locator('button').first().click()

    await retry(async () => {
      expect(await readText(browser, 'p')).toBe(value)
    })
  })

  test('works with useActionState if previousState parameter is not used in "use cache" function (separate export)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/use-action-state-separate-export')

    let value = await readText(browser, 'p')
    expect(value).toBe('-1')

    await browser.locator('button').first().click()

    await retry(async () => {
      value = await readText(browser, 'p')
      expect(value).toMatch(/\d\.\d+/)
    })

    await browser.locator('button').first().click()

    await retry(async () => {
      expect(await readText(browser, 'p')).toBe(value)
    })
  })

  test('works with "use cache" in method props', async ({ browser }) => {
    await openPage(browser, next, '/method-props')

    let [value1, value2] = await Promise.all([
      readText(browser, '#form-1 p'),
      readText(browser, '#form-2 p'),
    ])

    expect(value1).toBe('-1')
    expect(value2).toBe('-1')

    await browser.locator('#form-1 button').first().click()

    await retry(async () => {
      value1 = await readText(browser, '#form-1 p')
      expect(value1).toMatch(/1\.\d+/)
    })

    await browser.locator('#form-2 button').first().click()

    await retry(async () => {
      value2 = await readText(browser, '#form-2 p')
      expect(value2).toMatch(/2\.\d+/)
    })

    await browser.locator('#form-1 button').first().click()

    await retry(async () => {
      expect(await readText(browser, '#form-1 p')).toBe(value1)
    })

    await browser.locator('#form-2 button').first().click()

    await retry(async () => {
      expect(await readText(browser, '#form-2 p')).toBe(value2)
    })
  })

  test('works with "use cache" in static class methods', async ({ browser }) => {
    await openPage(browser, next, '/static-class-method')

    let value = await readText(browser, 'p')

    expect(value).toBe('-1')

    await browser.locator('button').first().click()

    await retry(async () => {
      value = await readText(browser, 'p')
      expect(value).toMatch(/\d\.\d+/)
    })

    await browser.locator('button').first().click()

    await retry(async () => {
      expect(await readText(browser, 'p')).toBe(value)
    })
  })

  test('renders the not-found page when `notFound()` is used', async ({ browser }) => {
    await openPage(browser, next, '/not-found')
    const text = await readText(browser, 'h2')
    expect(text).toBe('This page could not be found.')
  })
}

function registerDraftModeAndDiagnosticsTests(
  { next, isNextDev, isNextDeploy, isNextStart }: UseCacheTestContext,
  withCacheComponents: boolean
) {
  test.describe('should not read nor write cached data when draft mode is enabled', () => {
    test.each([
      {
        description: 'js enabled, with cookies',
        disableJavaScript: false,
        mode: 'with-cookies',
      },
      {
        description: 'js disabled, with cookies',
        disableJavaScript: true,
        mode: 'with-cookies',
      },
      {
        description: 'js enabled, without cookies',
        disableJavaScript: false,
        mode: 'without-cookies',
      },
      {
        description: 'js disabled, without cookies',
        disableJavaScript: true,
        mode: 'without-cookies',
      },
    ])('$description', async ({ disableJavaScript, mode }, { browser }) => {
      const pathname = `/draft-mode/${mode}`

      await openPage(browser, next, pathname, {
        // This test relies on a server action to set draft mode.
        // To ensure that it works for both fetch actions and MPA actions,
        // we test it with javascript disabled too.
        // (this is because of a bug where draft mode status was not correctly propagated to the workStore for MPA actions)
        disableJavaScript,
        pushErrorAsConsoleLog: true,
      })

      if (isNextDeploy) {
        // Wait for the background revalidation after the deployment to settle.
        const initialTopLevelValue = await readText(browser, '#top-level')

        await retry(async () => {
          await browser.reload()

          expect(await readText(browser, '#top-level')).not.toBe(initialTopLevelValue)
        }, reloadRetryTimeout)
      }

      const refreshAfterServerAction = async () => {
        if (disableJavaScript) {
          // A reload seems to automatically resubmit POST requests,
          // so if we submitted an MPA action, it'll trigger the action again,
          // which in this case will toggle draftMode again.
          await browser.goto(new URL(pathname, next.url).href)
        } else {
          await browser.reload()
        }
      }

      expect(await readText(browser, 'button#toggle')).toBe('Enable Draft Mode')

      const initialTopLevelValue = await readText(browser, '#top-level')

      // Draft mode is disabled, cached data should be returned on refresh.

      const initialClosureValue = await readText(browser, '#closure')

      await browser.reload()

      expect(await readText(browser, '#top-level')).toBe(initialTopLevelValue)
      expect(await readText(browser, '#closure')).toBe(initialClosureValue)

      // Enable draft mode.
      await browser.locator('button#toggle').first().click()

      // When reading cookies, we expect an error.
      // TODO: Ideally this would be a compile-time error.
      if (mode === 'with-cookies') {
        return retry(async () => {
          const logs = await browserLogs(browser)

          const expectedErrorMessage = disableJavaScript
            ? 'Failed to load resource: the server responded with a status of 500 (Internal Server Error)'
            : isNextDev
              ? 'Route "/draft-mode/[mode]": `cookies()` can\'t be read inside `"use cache"`. Read it outside the cached function and pass what you need as an argument.\nLearn more: https://nextjs.org/docs/messages/next-request-in-use-cache'
              : GENERIC_RSC_ERROR

          expect(logs).toMatchObject(
            expect.arrayContaining([{ source: 'error', message: expectedErrorMessage }])
          )
        })
      }

      await element(browser, 'button#toggle:enabled', 10_000)

      expect(await readText(browser, 'button#toggle')).toBe('Disable Draft Mode')

      // Draft mode is now enabled, no cached data should be returned on refresh.

      const newTopLevelValue = await readText(browser, '#top-level')
      const newClosureValue = await readText(browser, '#closure')

      expect(newTopLevelValue).not.toBe(initialTopLevelValue)
      expect(newClosureValue).not.toBe(initialClosureValue)

      await refreshAfterServerAction()

      expect(await readText(browser, '#top-level')).not.toBe(newTopLevelValue)

      expect(await readText(browser, '#closure')).not.toBe(newClosureValue)

      await browser.locator('button#toggle').first().click()
      await element(browser, 'button#toggle:enabled', 10_000)

      expect(await readText(browser, 'button#toggle')).toBe('Enable Draft Mode')

      // Draft mode is disabled again, the initially cached data should be
      // returned again.

      await refreshAfterServerAction()

      expect(await readText(browser, '#top-level')).toBe(initialTopLevelValue)
      expect(await readText(browser, '#closure')).toBe(initialClosureValue)
    })
  })

  if (isNextDev) {
    if (!withCacheComponents) {
      test('should not have unhandled rejection of Request data promises when use cache is enabled without cacheComponents', async () => {
        await render(next, '/unhandled-promise-regression')
        // We assert both to better defend against changes in error messaging invalidating this test silently.
        // They are today asserting the same thing
        expect(await next.get<string>('cliOutput')).not.toContain(
          'During prerendering, `cookies()` rejects when the prerender is complete.'
        )
        expect(await next.get<string>('cliOutput')).not.toContain(
          'During prerendering, `headers()` rejects when the prerender is complete.'
        )
        expect(await next.get<string>('cliOutput')).not.toContain(
          'During prerendering, `connection()` rejects when the prerender is complete.'
        )
        expect(await next.get<string>('cliOutput')).not.toContain('HANGING_PROMISE_REJECTION')
      })
    }

    test('replays logs from "use cache" functions', async ({ browser }) => {
      await openPage(browser, next, '/logs', { recordLogs: true })
      const initialLogs = await getSanitizedLogs(browser)

      const expectedOutsideBadge = withCacheComponents ? 'Prerender' : 'Server'

      // We ignore the logged time string at the end of this message:
      const logMessageWithDateRegexp = /^ Cache {2}deep inside /

      let logMessageWithCachedDate: string | undefined

      await retry(async () => {
        expect(initialLogs).toMatchObject(
          expect.arrayContaining([
            ` ${expectedOutsideBadge}  outside`,
            ' Cache  inside',
            expect.stringMatching(logMessageWithDateRegexp),
          ])
        )

        logMessageWithCachedDate = initialLogs.find((log) => logMessageWithDateRegexp.test(log))

        expect(logMessageWithCachedDate).toBeDefined()
      })

      // Load the page again and expect the cached logs to be replayed again.
      // We're using an explicit `loadPage` instead of `refresh` here, to start
      // with an empty set of logs.
      await openPage(browser, next, await browser.url(), {
        recordLogs: true,
        waitHydration: false,
      })

      await retry(async () => {
        const newLogs = await getSanitizedLogs(browser)

        expect(newLogs).toMatchObject(
          expect.arrayContaining([
            ` ${expectedOutsideBadge}  outside`,
            ' Cache  inside',
            logMessageWithCachedDate,
          ])
        )
      })
    })
  }

  if (isNextStart && withCacheComponents) {
    test('should exclude inner caches and omitted caches from the resume data cache (RDC)', async () => {
      await fetch(next.url + '/rdc')

      const resumeDataCache = await extractResumeDataCacheFromPostponedState(
        JSON.parse(await next.call<string>('readFile', '.next/server/app/rdc.meta')).postponed
      )

      const cacheKeys = Array.from(resumeDataCache.cache.keys())

      expect(cacheKeys).not.toContain(expect.stringContaining('non-prefetchable'))

      // There should be no cache entry for the "middle" cache function, because
      // it's only used inside another cache scope ("outer"). Whereas "inner" is
      // also used inside a prerender scope (the page). Additionally, there
      // should also be no cache entry for "short", because it has a short
      // lifetime and is subsequently omitted from the prerendered shell. The
      // following expectation is matching on the full list. If any additional
      // keys are found, the test will fail and print the unexpected keys.
      expect(cacheKeys).toMatchObject([
        // Note: We're matching on the args that are encoded into the respective
        // cache keys.
        expect.stringContaining('["outer"]'),
        expect.stringContaining('["inner"]'),
        ...(withCacheComponents
          ? []
          : // With legacy PPR, the "short" cache is included in the prerendered
            // shell.
            [expect.stringContaining('[{"id":"short"},"$undefined"]]')]),
      ])
    })
  }

  test.describe('usage in node_modules', () => {
    test('should cache results when using a directive without a handler', async ({ browser }) => {
      await openPage(browser, next, '/directive-in-node-modules/without-handler')
      const randomOne = await readText(browser, '#one')
      const randomTwo = await readText(browser, '#two')
      expect(randomOne).toBe(randomTwo)
    })
    test('should cache results when using a directive with a handler', async ({ browser }) => {
      await openPage(browser, next, '/directive-in-node-modules/with-handler')
      const randomOne = await readText(browser, '#one')
      const randomTwo = await readText(browser, '#two')
      expect(randomOne).toBe(randomTwo)
    })
  })
}

function registerMetadataTests(
  { next, isNextDev }: UseCacheTestContext,
  withCacheComponents: boolean
) {
  test('shares caches between the page/layout and generateMetadata', async ({ browser }) => {
    await openPage(browser, next, '/generate-metadata')
    const layoutData = await readText(browser, '#layout-data')
    const pageData = await readText(browser, '#page-data')
    const title = await browser.title()

    expect(layoutData).toBe(pageData)
    expect(pageData).toBe(title)

    const initialDescription = await attachedAttribute(
      browser,
      'meta[name="description"]',
      'content'
    )

    expect(initialDescription).not.toBe(title)

    await browser.reload()

    const description = await attachedAttribute(browser, 'meta[name="description"]', 'content')

    // TODO: After #78703 has landed, we can enable the outer 'use cache' in
    // generateMetadata, and still have the cached title (a nested cache) be
    // shared with the page/layout. Then the description will also be cached (by
    // the outer 'use cache'), and this expectation needs to be flipped.
    expect(description).not.toBe(initialDescription)
  })

  if (withCacheComponents) {
    test('can resume a cached generateMetadata function', async ({ browser }) => {
      // In dev the initial request fills the caches while streaming the
      // response. The second request will have filled caches and serves a
      // prod-like shell.
      if (isNextDev) {
        await fetch(next.url + '/generate-metadata-resume/nested')
      }

      // First load the page with JavaScript disabled, to ensure that the
      // generateMetadata result was included in the prerendered shell.
      await openPage(browser, next, '/generate-metadata-resume/nested', {
        disableJavaScript: true,
      })

      // The title must be in the head if it was prerendered.
      const title = await titleText(browser)
      expectDateString(title)

      // Load the page again, now with JavaScript enabled.
      await openPage(browser, next, '/generate-metadata-resume/nested')

      // If there was no cache hit from the RDC during the resume, we'd observe
      // a different title.
      expect(await browser.title()).toBe(title)
    })

    // TODO(restart-on-cache-miss):
    // in dev, cached Page components and generateMetadata can end up delayed into the dynamic stage
    // even if they don't read params. This is because the `params` promise is delayed a task (for staging purposes),
    // and thus encoding the cache key takes a task (but is not itself tracked as a cache read).
    // If this happens, then we won't see a cache miss, and don't wait for caches to warm,
    // so they'll end up delayed, like they're not cached at all.
    // This breaks the tests expectations about what's in the static shell, so we're skipping it in dev for now.
    if (!isNextDev) {
      test('can resume a cached generateMetadata function that does not read params', async ({
        browser,
      }) => {
        // First load the page with JavaScript disabled, to ensure that the
        // generateMetadata result was included in the prerendered shell.
        await openPage(browser, next, '/generate-metadata-resume/params-unused/foo', {
          disableJavaScript: true,
        })

        // The metadata must be in the head if it was prerendered.
        const title = await titleText(browser)
        expectDateString(title)
        const description = await attachedAttribute(
          browser,
          'head meta[name="description"]',
          'content'
        )
        expectDateString(description)

        // Load the page again, now with JavaScript enabled.
        await openPage(browser, next, '/generate-metadata-resume/params-unused/foo')

        // If there was no cache hit from the RDC during the resume, we'd observe
        // different metadata.
        const title2 = await browser.title()
        const description2 = await attachedAttribute(
          browser,
          // Select the last meta element, in case another one was added during
          // the resume due to a cache miss.
          'meta[name="description"]:last-of-type',
          'content'
        )

        if (isNextDev) {
          expect(title2).toBe(title)
          expect(description2).toBe(description)
        } else {
          // TODO: Omitting unused params from cache keys (and upgrading cache
          // keys when they are used) is not yet implemented. Remove this else
          // branch once it is.
          expect(title2).not.toBe(title)
          expect(description2).not.toBe(description)
        }
      })
    }

    test('can serialize parent metadata as generateMetadata argument', async ({ browser }) => {
      await openPage(browser, next, '/generate-metadata-resume/nested')

      // The metadata must be in the head if it was prerendered.
      const canonicalUrl = await attachedAttribute(browser, 'head link[rel="canonical"]', 'href')

      expect(canonicalUrl).toBe('https://example.com/baz/qux')

      // There should be no timeout error.
      await overlay(browser).waitForNoErrorToast()
    })

    test('makes a cached generateMetadata function that implicitly depends on params dynamic during prerendering', async ({
      browser,
    }) => {
      // First load the page with JavaScript disabled, to ensure that no
      // generateMetadata result was included in the prerendered shell.
      await openPage(browser, next, '/generate-metadata-resume/canonical/foo', {
        disableJavaScript: true,
      })

      // The metadata would be in the head if it was prerendered.
      await attachedElement(browser, 'head')
      expect(await browser.locator('link[rel="canonical"]').isVisible()).toBe(false)

      // However, it should have been added to the body during the resume.
      expect(await attachedAttribute(browser, 'link[rel="canonical"]', 'href')).toBe(
        'https://example.com/baz/qux'
      )

      // Load the page again, now with JavaScript enabled.
      await openPage(browser, next, '/generate-metadata-resume/canonical/foo')

      // There should be no timeout error.
      await overlay(browser).waitForNoErrorToast()
    })

    test('makes a cached generateMetadata function that reads params dynamic during prerendering', async ({
      browser,
    }) => {
      // First load the page with JavaScript disabled, to ensure that no
      // generateMetadata result was included in the prerendered shell.
      await openPage(browser, next, '/generate-metadata-resume/params-used/foo', {
        disableJavaScript: true,
      })

      // The metadata would be in the head if it was prerendered.
      await attachedElement(browser, 'head')
      expect(await browser.locator('title').isVisible()).toBe(false)
      expect(await browser.locator('meta[name="description"]').isVisible()).toBe(false)

      // However, it should have been added to the body during the resume.
      const title = await browser.title()
      expect(title).toBeDefined()
      expectDateString(title)
      const description = await attachedAttribute(browser, 'meta[name="description"]', 'content')
      expectDateString(description)

      // Load the page again, now with JavaScript enabled.
      await openPage(browser, next, '/generate-metadata-resume/params-used/foo')

      // We should see the same cached metadata again.
      expect(await browser.title()).toBe(title)
      expect(await attachedAttribute(browser, 'meta[name="description"]', 'content')).toBe(
        description
      )
    })

    test('can resume a cached generateViewport function', async ({ browser }) => {
      // First load the page with JavaScript disabled, to ensure that the
      // generateViewport result was included in the prerendered shell.
      await openPage(browser, next, '/generate-viewport-resume', {
        disableJavaScript: true,
      })

      // The meta tag must be in the head if it was prerendered.
      const viewport = await attachedAttribute(browser, 'head meta[name="viewport"]', 'content')
      const [, initialScale] = viewport.match(/initial-scale=([\d.]+)/) ?? []
      expect(Number(initialScale)).toEqual(expect.any(Number))

      // Load the page again, now with JavaScript enabled.
      await openPage(browser, next, '/generate-viewport-resume')

      // If there was no cache hit from the RDC during the resume, we'd observe
      // a different value.
      const viewport2 = await attachedAttribute(
        browser,
        // Select the last meta element, in case another one was added during
        // the resume due to a cache miss.
        'meta[name="viewport"]:last-of-type',
        'content'
      )
      const [, initialScale2] = viewport2.match(/initial-scale=([\d.]+)/) ?? []
      expect(initialScale2).toBe(initialScale)
    })

    test('can resume a cached generateViewport function that does not read params', async ({
      browser,
    }) => {
      // First load the page with JavaScript disabled, to ensure that the
      // generateViewport result was included in the prerendered shell.
      await openPage(browser, next, '/generate-viewport-resume/params-unused/red', {
        disableJavaScript: true,
      })

      // The meta tag must be in the head if it was prerendered.
      const viewport = await attachedAttribute(browser, 'head meta[name="viewport"]', 'content')
      const [, initialScale, maximumScale] =
        viewport.match(/initial-scale=([\d.]+), maximum-scale=([\d.]+)/) ?? []
      expect(Number(initialScale)).toEqual(expect.any(Number))
      expect(Number(maximumScale)).toEqual(expect.any(Number))

      // Load the page again, now with JavaScript enabled.
      await openPage(browser, next, '/generate-viewport-resume/params-unused/red')

      // If there was no cache hit from the RDC during the resume, we'd observe
      // a different meta tag.
      const viewport2 = await attachedAttribute(
        browser,
        // Select the last meta element, in case another one was added during
        // the resume due to a cache miss.
        'meta[name="viewport"]:last-of-type',
        'content'
      )
      const [, initialScale2, maximumScale2] =
        viewport2.match(/initial-scale=([\d.]+), maximum-scale=([\d.]+)/) ?? []

      if (isNextDev) {
        expect(initialScale2).toBe(initialScale)
        expect(maximumScale2).toBe(maximumScale)
      } else {
        // TODO: Omitting unused params from cache keys (and upgrading cache
        // keys when they are used) is not yet implemented. Remove this else
        // branch once it is.
        expect(initialScale2).not.toBe(initialScale)
        expect(maximumScale2).not.toBe(maximumScale)
      }
    })

    test('makes a cached generateViewport function that reads params dynamic during prerendering', async ({
      browser,
    }) => {
      // The page is fully dynamic, so we can only observe that the values are
      // cached on subsequent requests.
      await openPage(browser, next, '/generate-viewport-resume/params-used/red')

      const viewport = await attachedAttribute(browser, 'meta[name="viewport"]', 'content')
      const [, initialScale, maximumScale] =
        viewport.match(/initial-scale=([\d.]+), maximum-scale=([\d.]+)/) ?? []
      expect(Number(initialScale)).toEqual(expect.any(Number))
      expect(Number(maximumScale)).toEqual(expect.any(Number))

      await browser.reload()

      const viewport2 = await attachedAttribute(browser, 'meta[name="viewport"]', 'content')
      const [, initialScale2, maximumScale2] =
        viewport2.match(/initial-scale=([\d.]+), maximum-scale=([\d.]+)/) ?? []
      expect(initialScale2).toBe(initialScale)
      expect(maximumScale2).toBe(maximumScale)
    })
    // end withCacheComponents
  }
}

function registerDeduplicationTests({ next, isNextDev, isNextDeploy }: UseCacheTestContext) {
  test('caches a higher-order component in a "use cache" module', async ({ browser }) => {
    await openPage(browser, next, '/hoc/foo')
    const slug = await readText(browser, '#slug')
    expect(slug).toBe('foo')
    const date = await readText(browser, '#date')
    expectDateString(date)
    await browser.reload()
    expect(await readText(browser, '#date')).toBe(date)
  })

  test('ignores unused arguments in a "use cache" function', async ({ browser }) => {
    await openPage(browser, next, '/unused-args')
    const initialNumbers = await readText(browser, '#numbers')
    await browser.reload()
    const numbers = await readText(browser, '#numbers')
    expect(numbers).toBe(initialNumbers)
  })

  if (isNextDev) {
    test('should not log "use cache" functions called from client', async ({ browser }) => {
      await openPage(browser, next, '/passed-to-client')
      const outputIndex = (await next.get<string>('cliOutput')).length

      await browser.locator('#submit-button').first().click()

      await retry(async () => {
        const logs = stripVTControlCharacters(
          (await next.get<string>('cliOutput')).slice(outputIndex)
        )
        // Should have the POST request but not the function log
        expect(logs).toContain('POST /passed-to-client')
        expect(logs).not.toContain('└─ ƒ')
      })
    })
  }

  test('should allow nested short-lived caches after connection()', async ({ browser }) => {
    const cacheValues = {
      'revalidate-zero': /bare-revalidate-zero: \d+/,
      'low-expire': /bare-low-expire: \d+/,

      'explicit-revalidate-zero': /explicit-revalidate-zero: \d+/,
      'explicit-low-expire': /explicit-low-expire: \d+/,

      'explicit-long-revalidate-zero': /explicit-long-revalidate-zero: \d+/,
      'explicit-long-low-expire': /explicit-long-low-expire: \d+/,
    }

    // In dev the initial request fills the caches while streaming the
    // response. The second request will have filled caches and serves a
    // prod-like shell.
    if (isNextDev) {
      await fetch(next.url + '/short-lived-caches')
    }

    // Check the prerendered shell (no JS).
    {
      await openPage(browser, next, '/short-lived-caches', {
        disableJavaScript: true,
      })

      const html = await browser.evaluate(() => document.documentElement.outerHTML)

      // Static content should be in the shell.
      expect(await readText(browser, '#static')).toBe('Static content')

      // Explicit long cacheLife should be in the shell despite short-lived inner
      // caches.
      const expectIncluded = async (id: keyof typeof cacheValues) => {
        // Look for elements within <main> to exlude streaming fizz chunks.
        // NOTE: content being present in the shell is only reliable in cacheComponents
        if (await gate(next, 'cacheComponents')) {
          expect(await readText(browser, `main #${id}`)).toMatch(cacheValues[id])
        }
        // The cache will be present in HTML shell, streaming HTML, and the RSC payload.
        // It should have consistent values across all of those.
        expect(getUniqueRegexMatches(html, cacheValues[id])).toHaveLength(1)
      }
      await expectIncluded('explicit-long-revalidate-zero')
      await expectIncluded('explicit-long-low-expire')

      // For the other caches, the outer cache was omitted from the prerender, so they
      // should not be visible in the HTML shell.
      const expectExcluded = async (id: keyof typeof cacheValues) => {
        // Look for elements within <main> to exlude streaming fizz chunks.
        // NOTE: content being present in the shell is only reliable in cacheComponents
        if (await gate(next, 'cacheComponents')) {
          expect(await browser.locator(`main #${id}`).count()).toBe(0)
        }
        // The cache will be present in streaming HTML and the RSC payload.
        // It should have consistent values across both of those.
        expect(getUniqueRegexMatches(html, cacheValues[id])).toHaveLength(1)
      }
      await expectExcluded('revalidate-zero')
      await expectExcluded('low-expire')
      await expectExcluded('explicit-revalidate-zero')
      await expectExcluded('explicit-low-expire')
    }

    // Now check with JS enabled to verify dynamic content loads.
    {
      await openPage(browser, next, '/short-lived-caches', {
        pushErrorAsConsoleLog: true,
      })

      // Dynamic content should eventually render.
      await element(browser, '#revalidate-zero')
      await retry(async () => {
        // No explicit outer cacheLife (after connection()).
        expect(await readText(browser, '#revalidate-zero')).toMatch(cacheValues['revalidate-zero'])
        expect(await readText(browser, '#low-expire')).toMatch(cacheValues['low-expire'])

        // Explicit short cacheLife - excluded from prerender.
        expect(await readText(browser, '#explicit-revalidate-zero')).toMatch(
          cacheValues['explicit-revalidate-zero']
        )
        expect(await readText(browser, '#explicit-low-expire')).toMatch(
          cacheValues['explicit-low-expire']
        )
      })

      await assertNoConsoleErrors(browser)
    }
  })

  test('should dedupe shared inner caches across different outer caches', async ({ browser }) => {
    await openPage(browser, next, '/nested/1')
    const first = await readText(browser, '.inner:nth-of-type(1)')
    const second = await readText(browser, '.inner:nth-of-type(2)')
    expect(first).toBe(second)
  })

  if (!isNextDeploy) {
    // In deploy mode, concurrent requests could hit different instances.
    test('should dedupe a streaming cache across concurrent requests', async () => {
      const [first, second] = await Promise.all([
        render(next, '/streaming'),
        // Delay the second request to ensure deduping also works when the
        // first request has already started streaming.
        setTimeout(500).then(() => render(next, '/streaming')),
      ])

      // Both requests should contain the cached content.
      expect(first).toContain('<p class="content">')
      expect(second).toContain('<p class="content">')

      // Both requests should get the same cached value.
      const getContent = (html: string) => html.match(/<p class="content">([^<]+)<\/p>/)?.[1]

      expect(getContent(first)).toBe(getContent(second))

      // The leader streams with a loading boundary visible in the initial HTML,
      // while the cross-request joiner resolves from the fully collected result
      // with no loading boundary. We don't know which request is the leader,
      // but exactly one should have it.
      const streamed = [first, second].filter((html) => html.includes('<p class="loading">'))
      expect(streamed).toHaveLength(1)
    })
  }

  test('should resolve different children correctly when deduping', async ({ browser }) => {
    await openPage(browser, next, '/cached-with-children')
    const childA = await readText(browser, '.wrapper:first-child .children')
    const childB = await readText(browser, '.wrapper:last-child .children')
    expect(childA).toBe('Child A')
    expect(childB).toBe('Child B')

    // The random value from the cache function should be the same for both
    // wrappers, confirming the invocation was actually deduped.
    const randA = await readText(browser, '.wrapper:first-child .rand')
    const randB = await readText(browser, '.wrapper:last-child .rand')
    expect(randA).toBe(randB)
  })

  test('should dedupe private caches for concurrent calls within a single request', async ({
    browser,
  }) => {
    await openPage(browser, next, '/private-dedup')
    const first = await readText(browser, '.rand:nth-of-type(1)')
    const second = await readText(browser, '.rand:nth-of-type(2)')
    expect(first).toBe(second)
  })

  test('should dedupe private caches for sequential calls within a single request', async () => {
    const $ = await render$(next, '/private-dedup-sequential')
    expect($('.first').text()).toBe($('.second').text())
  })

  test('should dedupe caches for sequential calls within a single request', async () => {
    const $ = await render$(next, '/dedup-sequential')
    expect($('.first').text()).toBe($('.second').text())
  })

  test('should dedupe sequential calls in a server action and its subsequent render', async ({
    browser,
  }) => {
    await openPage(browser, next, '/action-dedupe')

    const initial = await readText(browser, '.first')
    expect(await readText(browser, '.second')).toBe(initial)

    // With no revalidation, the action's two reads and the re-render's two
    // reads all serve the entry that the initial render produced.
    await browser.locator('#no-revalidate').first().click()

    await retry(async () => {
      expect(await next.get<string>('cliOutput')).toContain(
        `action-dedupe: plain action read ${initial} ${initial}`
      )
    })

    expect(await readText(browser, '.first')).toBe(initial)
    expect(await readText(browser, '.second')).toBe(initial)

    // The action reads the still-valid entry twice, then revalidates the tag.
    // The re-render must not reuse that entry, but its own two reads must share
    // the entry the first of them regenerated.
    await browser.locator('#revalidate').first().click()

    await retry(async () => {
      expect(await readText(browser, '.first')).not.toBe(initial)
    })

    const revalidated = await readText(browser, '.first')
    expect(await readText(browser, '.second')).toBe(revalidated)

    expect(await next.get<string>('cliOutput')).toContain(
      `action-dedupe: revalidate action read ${initial} ${initial}`
    )
  })

  test('dedupes private caches across concurrent requests in dev but not in production', async () => {
    const [first$, second$] = await Promise.all([
      render$(next, '/private-dedup-cross-request'),
      render$(next, '/private-dedup-cross-request'),
    ])

    const firstValue = first$('.rand').text()
    const secondValue = second$('.rand').text()

    if (isNextDev) {
      // In dev, private caches are persisted and keyed by the request's cookies
      // and headers, so two concurrent requests with identical request data
      // join one in-flight invocation and share a single fill. Different
      // cookies or headers yield different entries; that's covered by 'keys
      // persisted entries by cookies in dev' and 'keys persisted entries by
      // headers in dev' in the use-cache-private suite.
      expect(firstValue).toBe(secondValue)
    } else {
      // In production, private caches are not persisted, so each request
      // generates its own entry; across requests they are never deduped.
      expect(firstValue).not.toBe(secondValue)
    }
  })

  test('should stream the result of a deduped invocation', async () => {
    const html = await fetch(next.url + '/nested/2').then((response) => response.text())

    // The loading boundaries of both inner cache functions are expected to be
    // shown while the page is loading.
    expectRepeated(html, '<p class="loading">Loading...</p>', 2)
  })

  test('serves a stale cache entry on reload in dev and warms a fresh one in the background', async ({
    browser,
  }) => {
    await openPage(browser, next, '/stale-while-revalidate')
    const initialValue = await readText(browser, '#value', 10_000)

    // Let the 2s `revalidate` elapse. The entry is now stale, but still far
    // inside its 300s `expire` window.
    await setTimeout(3000)

    await browser.reload()
    const reloadedValue = await readText(browser, '#value', 10_000)

    if (isNextDev) {
      // In dev the default in-memory cache handler serves the stale entry
      // instead of dropping it at `revalidate`, so the reload shows the
      // previous value immediately and warms a fresh entry in the background.
      expect(reloadedValue).toBe(initialValue)

      // A subsequent reload reflects the freshly warmed value.
      await retry(async () => {
        await browser.reload()
        const warmedValue = await readText(browser, '#value', 10_000)
        expect(warmedValue).not.toBe(initialValue)
      }, reloadRetryTimeout)
    } else {
      // In production the in-memory handler keeps dropping the entry at
      // `revalidate`, so the reload re-runs the cache and shows a fresh value.
      expect(reloadedValue).not.toBe(initialValue)
    }
  })
}

async function getSanitizedLogs(browser: Browser): Promise<string[]> {
  const logs = await browserLogsWithArgs(browser)

  return logs.map(({ args }) =>
    format(...args.map((arg) => (typeof arg === 'string' ? stripVTControlCharacters(arg) : arg)))
  )
}

async function extractResumeDataCacheFromPostponedState(state: string) {
  const { createRenderResumeDataCache } = await loadRepoHelper<ResumeDataCacheModule>(
    'node_modules/next/dist/server/resume-data-cache/resume-data-cache.js'
  )
  const postponedStringLengthMatch = state.match(/^([0-9]*):/)![1]
  const postponedStringLength = parseInt(postponedStringLengthMatch)

  return createRenderResumeDataCache(
    state.slice(postponedStringLengthMatch.length + postponedStringLength + 1),
    undefined
  )
}

function getUniqueRegexMatches(text: string, pattern: RegExp) {
  const uniqueMatches = new Set<string>()
  for (const match of text.matchAll(new RegExp(pattern.source, pattern.flags + 'g'))) {
    // `matchAll` returns a match array for each occurence.
    // We don't care about groups, so just take the whole match.
    uniqueMatches.add(match[0])
  }
  return [...uniqueMatches]
}
