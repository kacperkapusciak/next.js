// Ported from test/e2e/app-dir/resume-data-cache/resume-data-cache.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { computeCacheBustingSearchParam } from 'next/dist/shared/lib/router/utils/cache-busting-search-param.js'
import { forceGate, forceGateLazy } from '../../../../support/gate.ts'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp, type NextApp, type NextAppOptions } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

// RDC and resume renders do not function in the same way in dev.
// This test suite asserts on production behavior.
export function registerResumeDataCacheTests({
  source,
  hostEnv,
}: Pick<NextAppOptions, 'source' | 'hostEnv'>) {
  test.describe('resume-data-cache', { skip: forceGate('!dev') }, () => {
    const next = createNextApp({
      source,
      hostEnv,
      setup: {
        env: {
          NEXT_PRIVATE_DEBUG_CACHE: '1',
          NEXT_TEST_CACHE_TAG_PREFIX:
            hostEnv?.__NEXT_PARTIAL_PREFETCHING === 'true'
              ? 'resume-data-cache:partial-prefetching'
              : 'resume-data-cache:default',
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const render = async (path: string) => (await fetch(next.url + path)).text()

    test.describe('should have consistent data between static and dynamic renders', () => {
      type TestCase = {
        name: string
        path: string
        valuePattern: RegExp
      }

      const htmlId = 'random-number'

      const testInitial = async ({ name, path, valuePattern }: TestCase) => {
        // First, extract the random number from the prerender.
        const initialRSC = await fetchStaticPageSegment(next, path).then((res) => res.text())
        const initialValue = getValueFromText(initialRSC, valuePattern)

        // Dynamic HTML should use the same value.
        const html = await render(path)
        const valueFromHTML = cheerio.load(html)(`p#${htmlId}`).text()
        expect(valueFromHTML).toBe(initialValue)
        // The value should be consistent across shell and resume.
        expectConsistentCacheValue(html, valuePattern, initialValue)

        // Dynamic RSC should use the same value.
        const rsc = await fetchRSC(next, path).then((res) => res.text())
        expect(rsc).toContain(initialValue)
        // We should not have multiple values for the cache in RSC.
        expectConsistentCacheValue(rsc, valuePattern, initialValue)
      }

      const testRevalidation = async ({
        name,
        path,
        cacheTag,
        valuePattern,
      }: TestCase & { cacheTag: string }) => {
        const initialValue = await getPrerenderedValueFromPageSegment(next, path, valuePattern)

        // Then revalidate the cached data. Note: Dynamic RSC requests don't trigger
        // actual revalidation - they only mark tags as needing revalidation.
        // The actual revalidation only occurs when accessing a static resource again.
        await fetch(`${next.url}/revalidate?tag=${cacheTag}`, { method: 'POST' })

        // Then get the dynamic RSC again and validate that it still contains the
        // same random number. The first request will get the stale data, but the
        // second request will get the fresh data as it'll eventually have
        // revalidated.
        const rsc = await fetchRSC(next, path).then((res) => res.text())
        // TODO: this seems to be race-y in deploy
        if (process.env.NEXT_TEST_MODE !== 'deploy') {
          expect(rsc).toContain(initialValue)
        }

        // In deploy mode, revalidation seems to take a while to propagate
        const POST_REVALIDATION_RETRY = 10_000

        // When the revalidation prerender completes, segment prefetches should start
        // containing a new value.
        let revalidatedValue = ''
        await expect(async () => {
          const rsc = await fetchStaticPageSegment(next, path).then((res) => res.text())
          expect(rsc).not.toContain(initialValue)
          revalidatedValue = getValueFromText(rsc, valuePattern)
        }, `${name} - segment prefetch should change`).toPass({ timeout: POST_REVALIDATION_RETRY })

        // Dynamic HTML should use the revalidated value.
        await expect(async () => {
          const html = await render(path)
          const valueFromHTML = cheerio.load(html)(`p#${htmlId}`).text()
          expect(valueFromHTML).toBe(revalidatedValue)
          // The value should be consistent across shell and resume.
          expectConsistentCacheValue(html, valuePattern, revalidatedValue)
        }, `${name} - dynamic HTML should contain the revalidated cache value`).toPass({
          timeout: POST_REVALIDATION_RETRY,
        })

        // Dynamic RSC requests should also use the revalidated value.
        await expect(async () => {
          const rsc = await fetchRSC(next, path).then((res) => res.text())
          expect(rsc).toContain(revalidatedValue)
          // We should not have multiple values for the cache in RSC.
          expectConsistentCacheValue(rsc, valuePattern, revalidatedValue)
        }, `${name} - dynamic RSC should contain the revalidated cache value`).toPass({
          timeout: POST_REVALIDATION_RETRY,
        })
      }

      test.describe('use cache', () => {
        const valuePattern = /cache-random-.+?-\d+-\d+\.\d+/

        test('initial', async () => {
          await testInitial({
            name: 'use cache - initial',
            path: '/use-cache/initial',
            valuePattern,
          })
        })

        // TODO: propagation of RDC after revalidation seems very flaky in deploy mode,
        // so we're skipping this test in deploy until we figure out why
        test('after revalidation', { skip: forceGate('!deploy') }, async () => {
          await testRevalidation({
            name: 'use cache - revalidation',
            path: '/use-cache/revalidation',
            cacheTag: 'test-use-cache-revalidation',
            valuePattern,
          })
        })
      })

      test.describe('fetch cache', () => {
        const valuePattern = /fetch-random-\d+-\d+\.\d+/

        test('initial', async () => {
          await testInitial({
            name: 'fetch cache - initial',
            path: '/fetch-cache/initial',
            valuePattern,
          })
        })

        // TODO: propagation of RDC after revalidation seems very flaky in deploy mode,
        // so we're skipping this test in deploy until we figure out why
        test('after revalidation', { skip: forceGate('!deploy') }, async () => {
          await testRevalidation({
            name: 'fetch cache - revalidation',
            path: '/fetch-cache/revalidation',
            cacheTag: 'test-fetch-cache-revalidation',
            valuePattern,
          })
        })
      })
    })

    test('should use RDC for server action re-renders', async ({ browser }) => {
      const url = '/server-action'
      const valuePattern = /cache-random-\d+\.\d+/

      const prerenderedCachedValue = await getPrerenderedValueFromPageSegment(
        next,
        url,
        valuePattern
      )

      // The values of the cache entry should be consistent across shell/resume.
      expectConsistentCacheValue(await render(url), valuePattern, prerenderedCachedValue)

      await openPage(browser, next, url, {
        pushErrorAsConsoleLog: true,
      })

      // Get the initial values
      const initialCachedValue = await readText(browser, '#cached-random')
      const initialUncachedValue = await readText(browser, '#uncached-random')

      expect(initialCachedValue).toBe(prerenderedCachedValue)

      // There should be no hydration errors due to a buildtime cache being
      // replaced by a new runtime cache
      await assertNoConsoleErrors(browser)

      await browser.locator('#refresh-button').click()

      // Wait for the action to complete and verify:
      // 1. The uncached value should change
      // 2. The cached value should remain the same (proving RDC is being used)
      await expect(async () => {
        const cachedValueAfterAction = await readText(browser, '#cached-random')
        const uncachedValueAfterAction = await readText(browser, '#uncached-random')

        // Uncached value should have changed - this proves the action caused a re-render
        expect(uncachedValueAfterAction).not.toBe(initialUncachedValue)

        // Cached value should remain the same - this proves the RDC is being used
        // to maintain consistency during server action re-renders
        expect(cachedValueAfterAction).toBe(initialCachedValue)
      }).toPass({ timeout: 3_000 })
    })

    test('should see fresh data after updateTag in server action with use cache', async ({
      browser,
    }) => {
      // This test verifies that when a server action calls updateTag(),
      // the subsequent re-render sees fresh data instead of stale RDC data.
      // This is the "read your own writes" behavior for 'use cache'.
      const url = '/revalidate-action'
      const valuePattern = /cache-random-\d+\.\d+/

      const prerenderedCachedValue = await getPrerenderedValueFromPageSegment(
        next,
        url,
        valuePattern
      )

      // The values of the cache entry should be consistent across shell/resume.
      expectConsistentCacheValue(await render(url), valuePattern, prerenderedCachedValue)

      await openPage(browser, next, url, {
        pushErrorAsConsoleLog: true,
      })

      // Get the initial cached value from the page render
      const initialCachedValue = await readText(browser, '#cached-value')
      const initialUncachedValue = await readText(browser, '#uncached-value')

      expect(initialCachedValue).toBe(prerenderedCachedValue)

      // There should be no hydration errors due to a buildtime cache being
      // replaced by a new runtime cache
      await assertNoConsoleErrors(browser)

      // Click the revalidate button to trigger the server action
      await browser.locator('#revalidate-button').click()

      // Wait for the re-render and verify:
      // 1. The uncached value should change (proves re-render happened)
      // 2. The cached value should ALSO change (proves updateTag was respected)
      await expect(async () => {
        const cachedValueAfterAction = await readText(browser, '#cached-value')
        const uncachedValueAfterAction = await readText(browser, '#uncached-value')

        // Uncached value should change - this proves the action triggered a re-render
        expect(uncachedValueAfterAction).not.toBe(initialUncachedValue)

        // Cached value should also change, which proves that the RDC read respected
        // pendingRevalidatedTags and fetched fresh data instead of returning
        // the stale value from the RDC.
        // If this fails, it means the RDC is not respecting updateTag()
        // calls made during server actions
        expect(cachedValueAfterAction).not.toBe(initialCachedValue)
      }).toPass({ timeout: 3_000 })
    })

    // The cache lookup assertions require local server logs.
    test(
      'fills the RDC from the cache handler for the embedded runtime prefetch',
      {
        skip: forceGate('start'),
      },
      async ({ browser }) => {
        await forceGateLazy(next, 'partialPrefetchingGlobal')
        const initialPage = cheerio.load(await render('/handler-handoff'))
        const initialValue = initialPage('#handoff-value').text()

        // The warm route populates the handler without changing the prerendered RDC.
        const warmResponse = await fetch(next.url + '/handler-handoff/warm')
        expect(warmResponse.status).toBe(200)
        const warmedValue = await warmResponse.text()
        expect(warmedValue).not.toBe(initialValue)

        await openPage(browser, next, '/handler-handoff')
        const handoffValue = browser.locator('#handoff-value').first()
        await handoffValue.waitFor({ timeout: 5_000 })
        await expect(handoffValue).toHaveText(initialValue)
        const outputIndex = (await next.get<string>('cliOutput')).length

        // Each revision has its own tag. The action invalidates the prerendered
        // result while the cache handler's replacement remains valid.
        const pendingActionResponse = livePage().waitForResponse(
          (response) =>
            new URL(response.url()).pathname === '/handler-handoff' &&
            response.request().method() === 'POST',
          { timeout: 60_000 }
        )
        await browser.locator('#revalidate-handoff').click()
        const actionResponse = await pendingActionResponse
        expect(actionResponse.status()).toBe(200)

        // Wait for the response to finish before checking the embedded prefetch.
        await actionResponse.finished()
        await expect(handoffValue).toHaveText(warmedValue, { timeout: 3_000 })

        const cacheKey = JSON.stringify('rdc-handler-handoff')
        // The foreground response and background prerender each fill their own RDC.
        // Their later stages must reuse it. The background work may still be
        // pending after the action response finishes.
        await expect(async () => {
          const cacheEntryOutput = (await next.get<string>('cliOutput'))
            .slice(outputIndex)
            .split('\n')
            .filter((line) => line.includes(cacheKey))
            .join('\n')
          expect(occurrences(cacheEntryOutput, 'RDC handoff handler hit request ')).toBe(1)
          expect(occurrences(cacheEntryOutput, 'RDC handoff handler hit prerender ')).toBe(1)
          expect(occurrences(cacheEntryOutput, 'Resume Data Cache entry not found')).toBe(2)
          expect(occurrences(cacheEntryOutput, 'Resume Data Cache entry found')).toBe(2)
        }).toPass({ timeout: 3_000 })
      }
    )

    test('should see fresh data after updateTag in server action with fetch cache', async ({
      browser,
    }) => {
      // This test verifies that when a server action calls updateTag(),
      // the subsequent re-render sees fresh data instead of stale RDC data.
      // This is the "read your own writes" behavior for fetch cache.
      const url = '/revalidate-fetch-action'
      const valuePattern = /fetch-random-\d+\.\d+/
      const prerenderedCachedValue = await getPrerenderedValueFromPageSegment(
        next,
        url,
        valuePattern
      )

      // The values of the cache entry should be consistent across shell/resume.
      expectConsistentCacheValue(await render(url), valuePattern, prerenderedCachedValue)

      await openPage(browser, next, url, {
        pushErrorAsConsoleLog: true,
      })

      // Get the initial cached value from the page render
      const initialCachedValue = await readText(browser, '#cached-value')
      const initialUncachedValue = await readText(browser, '#uncached-value')

      expect(initialCachedValue).toBe(prerenderedCachedValue)

      // There should be no hydration errors due to a buildtime cache being
      // replaced by a new runtime cache
      await assertNoConsoleErrors(browser)

      // Click the revalidate button to trigger the server action
      await browser.locator('#revalidate-button').click()

      // Wait for the re-render and verify:
      // 1. The uncached value should change (proves re-render happened)
      // 2. The cached value should ALSO change (proves updateTag was respected)
      await expect(async () => {
        const cachedValueAfterAction = await readText(browser, '#cached-value')
        const uncachedValueAfterAction = await readText(browser, '#uncached-value')

        // Uncached value should change - this proves the action triggered a re-render
        expect(uncachedValueAfterAction).not.toBe(initialUncachedValue)

        // Cached value should also change, which proves that the RDC read respected
        // pendingRevalidatedTags and fetched fresh data instead of returning
        // the stale value from the RDC.
        // If this fails, it means the RDC is not respecting updateTag()
        // calls made during server actions
        expect(cachedValueAfterAction).not.toBe(initialCachedValue)
      }).toPass({ timeout: 3_000 })
    })
  })
}

async function readText(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return element.textContent()
}

async function assertNoConsoleErrors(browser: Browser) {
  const logs = await browserLogs(browser)
  const warningsAndErrors = logs.filter((log) => {
    return (
      log.source === 'warning' ||
      (log.source === 'error' &&
        // These are expected when we visit 404 pages.
        !log.message.startsWith(
          'Failed to load resource: the server responded with a status of 404'
        ))
    )
  })

  expect(warningsAndErrors).toEqual([])
}

const occurrences = (text: string, part: string) => text.split(part).length - 1

function expectConsistentCacheValue(text: string, valuePattern: RegExp, expectedValue: string) {
  expect(getUniqueRegexMatches(text, valuePattern)).toEqual([expectedValue])
}

function getUniqueRegexMatches(text: string, pattern: RegExp) {
  const uniqueMatches = new Set<string>()
  for (const match of text.matchAll(new RegExp(pattern.source, pattern.flags + 'g'))) {
    // `matchAll` returns a match array for each occurrence.
    // We don't care about groups, so just take the whole match.
    uniqueMatches.add(match[0])
  }
  return [...uniqueMatches]
}

async function getPrerenderedValueFromPageSegment(
  next: NextApp,
  url: string,
  valuePattern: RegExp
) {
  const prerendered = await fetchStaticPageSegment(next, url).then((res) => res.text())
  return getValueFromText(prerendered, valuePattern)
}

function getValueFromText(text: string, valuePattern: RegExp) {
  const values = getUniqueRegexMatches(text, valuePattern)
  if (values.length === 0) {
    throw new Error(
      `Value pattern not found in prerender: ${valuePattern.source}\n\nText:\n\n{text}`
    )
  }
  if (values.length > 1) {
    throw new Error(
      `Found multiple values matching pattern: ${valuePattern.source}\n\nText:\n${text}`
    )
  }
  return values[0]
}

async function fetchRSC(next: NextApp, url: string) {
  return await fetchWithRSCCacheBuster(next, url, {
    headers: {
      RSC: '1',
    },
  })
}

async function fetchStaticPageSegment(next: NextApp, url: string) {
  const pathname = new URL(url, 'http://__n').pathname
  return await fetchWithRSCCacheBuster(next, url, {
    headers: {
      RSC: '1',
      'Next-Router-Prefetch': '1',
      'Next-Router-Segment-Prefetch': pathname + '/__PAGE__',
    },
  })
}

async function fetchWithRSCCacheBuster(
  next: NextApp,
  rawUrl: string,
  opts: RequestInit
): Promise<Response> {
  // convert to Headers to normalize header casing
  const headers = new Headers(opts.headers ?? {})

  const urlObject = new URL(rawUrl, next.url)
  urlObject.searchParams.set(
    '_rsc',
    await computeCacheBustingSearchParam(
      (headers.get('next-router-prefetch') ?? undefined) as Parameters<
        typeof computeCacheBustingSearchParam
      >[0],
      headers.get('next-router-segment-prefetch') ?? undefined,
      headers.get('next-router-state-tree') ?? undefined,
      headers.get('next-url') ?? undefined
    )
  )
  const url = urlObject.href
  const response = await fetch(url, {
    ...opts,
    headers,
  })
  if (response.url !== url) {
    console.error('URL mismatch with response (likely redirect)', {
      url,
      'response.url': response.url,
    })
  }
  return response
}
