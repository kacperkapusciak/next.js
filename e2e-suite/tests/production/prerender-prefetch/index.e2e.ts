// Ported from test/production/prerender-prefetch/index.test.ts
import { setTimeout as waitFor } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../support/live-page.ts'
import { createNextApp, fileRef, type NextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const source = 'test/production/prerender-prefetch/index.test.ts'

// `check()` retried once a second for 30 seconds.
const check = { timeout: 30_000, intervals: [1000] }

test.describe('Prerender prefetch', () => {
  const runTests = (
    next: NextApp,
    {
      optimisticClientCache,
    }: {
      optimisticClientCache?: boolean
    }
  ) => {
    const getData = async (path = '/blog/first') =>
      fetch(`${next.url}/_next/data/${await next.get('buildId')}${path}.json`, {
        headers: {
          purpose: 'prefetch',
        },
      })
    const getTime = async () => (await (await getData()).json()).pageProps.now as number
    const readTime = async (browser: Browser) => {
      const props = browser.locator('#props')
      await props.waitFor({ timeout: 5_000 })
      return JSON.parse((await props.textContent())!).now as number
    }
    const cliOutput = () => next.get<string>('cliOutput')

    test('should not revalidate during prefetching', async () => {
      const cliOutputStart = (await cliOutput()).length

      for (let i = 0; i < 3; i++) {
        for (const path of ['/blog/first', '/blog/second']) {
          const res = await getData(path)
          expect(res.status).toBe(200)
        }
        // do requests three times with 1 second between
        // to go over revalidate period
        await waitFor(1000)
      }
      expect((await cliOutput()).substring(cliOutputStart)).not.toContain('revalidating /blog')
    })

    test('should trigger revalidation after navigation', async ({ browser }) => {
      const initialDataRes = await getData()
      const initialData = await initialDataRes.json()
      await openPage(browser, next, '/')

      await browser.locator('#to-blog-first').click()

      // The source compares the parsed data with a `Response`, not with its JSON.
      await expect.poll(() => getData(), check).not.toEqual(initialData)
    })

    // Both tests make the client cache stale the same way, and update it differently.
    const updateCache = async (browser: Browser, update: string) => {
      await openPage(browser, next, '/')
      const startTime = await getTime()

      // ensure stale data is used by default
      await browser.locator('#to-blog-first').click()
      const outputIndex = (await cliOutput()).length

      await expect(browser.locator('#page')).toHaveText('blog/[slug]', { timeout: 30_000 })

      expect(await readTime(browser)).toBe(startTime)
      await browser.back()
      await browser.locator('#to-blog-first').waitFor({ timeout: 10_000 })

      // trigger revalidation of /blog/first
      await expect
        .poll(async () => {
          await (await fetch(next.url + '/blog/first')).text()
          return (await cliOutput()).substring(outputIndex)
        }, check)
        .toMatch(/revalidating \/blog first/)

      // wait for the revalidation to finish by comparing timestamps
      await expect.poll(getTime, { timeout: 3_000, intervals: [500] }).not.toBe(startTime)

      // now trigger cache update and navigate again
      await browser.evaluate(
        `${update}.finally(() => { window.prefetchDone = "yes" }).then(() => null)`
      )
      await expect
        .poll(() => browser.evaluate('window.prefetchDone ?? null'), { timeout: 30_000 })
        .toBe('yes')
      return startTime
    }

    test('should update cache using prefetch with unstable_skipClientCache', async ({
      browser,
    }) => {
      const startTime = await updateCache(
        browser,
        'next.router.prefetch("/blog/first", undefined, { unstable_skipClientCache: true })'
      )

      await browser.locator('#to-blog-first').click()
      await expect(browser.locator('#page')).toHaveText('blog/[slug]', { timeout: 30_000 })

      const newTime = await readTime(browser)
      expect(newTime).not.toBe(startTime)
      expect(isNaN(newTime)).toBe(false)
    })

    test('should update cache using router.push with unstable_skipClientCache', async ({
      browser,
    }) => {
      const startTime = await updateCache(
        browser,
        'next.router.push("/blog/first", undefined, { unstable_skipClientCache: true })'
      )

      await expect(browser.locator('#page')).toHaveText('blog/[slug]', { timeout: 30_000 })

      const newTime = await readTime(browser)
      expect(newTime).not.toBe(startTime)
      expect(isNaN(newTime)).toBe(false)
    })

    if (optimisticClientCache) {
      test('should attempt cache update on link hover/touch start', async ({ browser }) => {
        await openPage(browser, next, '/')
        const startTime = await getTime()

        // ensure stale data is used by default
        await browser.locator('#to-blog-first').click()
        await expect(browser.locator('#page')).toHaveText('blog/[slug]', { timeout: 30_000 })

        expect(await readTime(browser)).toBe(startTime)
        await browser.back()
        await browser.locator('#to-blog-first').waitFor({ timeout: 10_000 })
        const requests: string[] = []

        livePage().on('request', (req) => {
          requests.push(req.url())
        })

        // now trigger cache update and navigate again
        await expect
          .poll(async () => {
            await browser.locator('#to-blog-second').hover()
            await browser.locator('#to-blog-first').hover()
            return requests.some((url) => url.includes('/blog/first.json')) ? 'success' : requests
          }, check)
          .toBe('success')
      })
    } else {
      test('should not attempt client cache update on link hover/touch start', async ({
        browser,
      }) => {
        await openPage(browser, next, '/')
        let requests: string[] = []

        livePage().on('request', (req) => {
          requests.push(req.url())
        })

        await expect
          .poll(async () => {
            const cacheKeys = await browser.evaluate<string[]>(
              'Object.keys(window.next.router.sdc)'
            )
            return cacheKeys.some((url) => url.includes('/blog/first')) &&
              cacheKeys.some((url) => url.includes('/blog/second'))
              ? 'success'
              : JSON.stringify(requests, null, 2)
          }, check)
          .toBe('success')

        requests = []

        await browser.locator('#to-blog-second').hover()
        await browser.locator('#to-blog-first').hover()

        expect(requests.filter((url) => url.includes('.json'))).toEqual([])
      })
    }

    test('should handle failed data fetch and empty cache correctly', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('#to-blog-first').click()

      // trigger new build so buildId changes
      // `forcedPort` in the setup makes the restart use the same port
      const { url } = next
      await next.call('stop')
      await next.call('start')
      expect(next.url).toBe(url)

      // clear router cache
      await browser.evaluate('window.next.router.sdc = {}')
      await browser.evaluate('window.beforeNav = 1')

      await browser.back()
      await browser.locator('#to-blog-first').waitFor({ timeout: 10_000 })
      expect(await browser.evaluate('window.beforeNav ?? null')).toBeFalsy()
    })
  }

  test.describe('with optimisticClientCache enabled', () => {
    const next = createNextApp({
      source,
      setup: {
        files: {
          pages: fileRef('app/pages'),
        },
        dependencies: {},
        env: {
          // Simulate that a CDN has consumed the SWR cache-control header,
          // otherwise the browser will cache responses and which messes with
          // the expectations in this test.
          // See https://github.com/vercel/next.js/pull/70674 for context.
          NEXT_PRIVATE_CDN_CONSUMED_SWR_CACHE_CONTROL: '1',
        },
        // relies on changing build id
        disableAutoSkewProtection: true,
        forcedPort: 'random',
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    runTests(next, { optimisticClientCache: true })
  })

  test.describe('with optimisticClientCache disabled', () => {
    const next = createNextApp({
      source,
      setup: {
        files: {
          pages: fileRef('app/pages'),
        },
        nextConfig: {
          experimental: {
            optimisticClientCache: false,
          },
        },
        dependencies: {},
        env: {
          // Simulate that a CDN has consumed the SWR cache-control header,
          // otherwise the browser will cache responses and which messes with
          // the expectations in this test.
          // See https://github.com/vercel/next.js/pull/70674 for context.
          NEXT_PRIVATE_CDN_CONSUMED_SWR_CACHE_CONTROL: '1',
        },
        // relies on changing build id
        disableAutoSkewProtection: true,
        forcedPort: 'random',
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    runTests(next, { optimisticClientCache: false })
  })
})
