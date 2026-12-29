// Ported from test/e2e/prerender.test.ts
// Sandbox: fresh
import { AsyncResource } from 'node:async_hooks'
import { stat } from 'node:fs/promises'
import { join, sep } from 'node:path'
import { setTimeout as waitFor } from 'node:timers/promises'
import cheerio from 'cheerio'
import cookie from 'cookie'
import escapeRegex from 'escape-string-regexp'
import stripAnsi from 'strip-ansi'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../support/next-app.ts'
import { openPage } from '../../support/open.ts'
import { readText, retry } from './element-reads.util.ts'
import { overlay } from '../../support/overlay.ts'

const isNextStart = process.env.NEXT_TEST_MODE === 'start'
const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'
const isReact18 = process.env.NEXT_TEST_REACT_VERSION?.startsWith('18')

const normalizeRegEx = (src: string) => new RegExp(src).source.replace(/\^\//g, '^\\/')

const getCacheHeader = (res: Response) =>
  res.headers.get('x-nextjs-cache') || res.headers.get('x-vercel-cache')

/** The cache-control header consists of exactly these directives, in any order. */
function expectDirectives(header: string | null, directives: string[]) {
  const split = (header ?? '').split(',').map((directive) => directive.trim())
  expect(split).toEqual(expect.arrayContaining(directives))
  expect(split).toHaveLength(directives.length)
}

test.describe('Prerender', () => {
  const next = createNextApp({
    source: 'test/e2e/prerender.test.ts',
    setup: {
      files: {
        pages: fileRef('prerender/pages'),
        'world.txt': fileRef('prerender/world.txt'),
        'next.config.js': `module.exports = {
          async rewrites() {
            return [
              {
                source: '/some-rewrite/:item',
                destination: '/blog/post-:item',
              },
              {
                source: '/about',
                destination: '/lang/en/about',
              },
              {
                source: '/blocked-create',
                destination: '/blocking-fallback/blocked-create',
              },
            ]
          },
        }`,
      },
      dependencies: {
        firebase: '7.14.5',
      },
      // Only the next start suite checks the build summary. Deploy rejects
      // environment keys starting with an underscore.
      env: isNextStart ? { __NEXT_PRIVATE_DETERMINISTIC_BUILD_OUTPUT: '1' } : {},
      patchFileDelay: 500,
    },
  })
  let buildId: string
  test.beforeAll(async () => {
    await next.start()
    buildId = await next.get<string>('buildId')
  })
  test.afterAll(() => next.stop())

  const cliOutput = () => next.get<string>('cliOutput')

  const request = (pathname: string, init?: RequestInit) => fetch(next.url + pathname, init)

  const render = async (pathname: string) => (await request(pathname)).text()

  const manualRevalidate = (query: Record<string, string>, init?: RequestInit) =>
    request(`/api/manual-revalidate?${new URLSearchParams(query)}`, init)

  // The callback arrives as a message from the app's host, outside this test's async context,
  // and e2e cancels every poll started there. Binding it keeps the polls in the test.
  const patchFile = (
    filename: string,
    content: Parameters<typeof next.patchFile>[1],
    run: () => Promise<void>
  ) => next.patchFile(filename, content, AsyncResource.bind(run))

  async function waitForCacheWrite(
    prerenderPath: string,
    timeBeforeRevalidateMilliseconds: number,
    retries = 30
  ) {
    const jsonPath = join(
      next.testDir,
      await next.call<string>('getPrerenderFilePath', prerenderPath, '.html', {
        router: 'pages',
        route: { kind: 'PAGES', sourceRoute: '/blocking-fallback/[slug]' },
      })
    )
    await retry(async () => {
      const jsonLastModified = (await stat(jsonPath)).mtime.getTime()

      if (timeBeforeRevalidateMilliseconds > jsonLastModified) {
        throw new Error(
          `revalidate cache not past ${timeBeforeRevalidateMilliseconds} received time ${jsonLastModified}`
        )
      }
    }, retries * 500)
  }

  function isCachingHeader(cacheControl: string | null) {
    return !cacheControl || !/no-store|no-cache/.test(cacheControl)
  }

  const allowHeader = [
    'host',
    'x-matched-path',
    'x-prerender-revalidate',
    'x-prerender-revalidate-if-generated',
    'x-next-revalidated-tags',
    'x-next-revalidate-tag-token',
  ]

  const completeStaticPageClassification = {
    routeType: 'page',
    response: 'complete',
    compute: 'static',
  }
  const initialStaticFallbackClassification = {
    routeType: 'fallback',
    response: 'initial',
    compute: 'static',
  }
  const emptyBlockingPageClassification = {
    routeType: 'page',
    response: 'empty',
    compute: 'blocking',
  }

  const expectedManifestRoutes = () => ({
    '/': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/index.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 2,
      srcRoute: null,
    },
    '/blog/[post3]': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/blog/[post3].json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 10,
      srcRoute: '/blog/[post]',
    },
    '/blog/post-1': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/blog/post-1.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 10,
      srcRoute: '/blog/[post]',
    },
    '/blog/post-2': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/blog/post-2.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 10,
      srcRoute: '/blog/[post]',
    },
    '/blog/post-4': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/blog/post-4.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 10,
      srcRoute: '/blog/[post]',
    },
    '/blog/post-1/comment-1': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/blog/post-1/comment-1.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 2,
      srcRoute: '/blog/[post]/[comment]',
    },
    '/blog/post-2/comment-2': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/blog/post-2/comment-2.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 2,
      srcRoute: '/blog/[post]/[comment]',
    },
    '/blog/post.1': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/blog/post.1.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 10,
      srcRoute: '/blog/[post]',
    },
    '/catchall-explicit/another/value': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/catchall-explicit/another/value.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 1,
      srcRoute: '/catchall-explicit/[...slug]',
    },
    '/catchall-explicit/first': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/catchall-explicit/first.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 1,
      srcRoute: '/catchall-explicit/[...slug]',
    },
    '/catchall-explicit/hello/another': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/catchall-explicit/hello/another.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 1,
      srcRoute: '/catchall-explicit/[...slug]',
    },
    '/catchall-explicit/second': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/catchall-explicit/second.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 1,
      srcRoute: '/catchall-explicit/[...slug]',
    },
    '/catchall-explicit/[first]/[second]': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/catchall-explicit/[first]/[second].json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 1,
      srcRoute: '/catchall-explicit/[...slug]',
    },
    '/catchall-explicit/[third]/[fourth]': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/catchall-explicit/[third]/[fourth].json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 1,
      srcRoute: '/catchall-explicit/[...slug]',
    },
    '/catchall-optional': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/catchall-optional.json`,
      initialRevalidateSeconds: false,
      srcRoute: '/catchall-optional/[[...slug]]',
    },
    '/catchall-optional/value': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/catchall-optional/value.json`,
      initialRevalidateSeconds: false,
      srcRoute: '/catchall-optional/[[...slug]]',
    },
    '/large-page-data': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/large-page-data.json`,
      initialRevalidateSeconds: false,
      srcRoute: null,
    },
    '/another': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/another.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 1,
      srcRoute: null,
    },
    '/preview': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/preview.json`,
      initialRevalidateSeconds: false,
      srcRoute: null,
    },
    '/api-docs/first': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/api-docs/first.json`,
      initialRevalidateSeconds: false,
      srcRoute: '/api-docs/[...slug]',
    },
    '/blocking-fallback-once/404-on-manual-revalidate': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/blocking-fallback-once/404-on-manual-revalidate.json`,
      initialRevalidateSeconds: false,
      srcRoute: '/blocking-fallback-once/[slug]',
    },
    '/blocking-fallback-some/a': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/blocking-fallback-some/a.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 1,
      srcRoute: '/blocking-fallback-some/[slug]',
    },
    '/blocking-fallback-some/b': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/blocking-fallback-some/b.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 1,
      srcRoute: '/blocking-fallback-some/[slug]',
    },
    '/blocking-fallback/lots-of-data': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/blocking-fallback/lots-of-data.json`,
      initialRevalidateSeconds: false,
      srcRoute: '/blocking-fallback/[slug]',
    },
    '/blocking-fallback/test-errors-1': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/blocking-fallback/test-errors-1.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 1,
      srcRoute: '/blocking-fallback/[slug]',
    },
    '/blog': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/blog.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 10,
      srcRoute: null,
    },
    '/default-revalidate': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/default-revalidate.json`,
      initialRevalidateSeconds: false,
      srcRoute: null,
    },
    '/dynamic/[first]': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/dynamic/[first].json`,
      initialRevalidateSeconds: false,
      srcRoute: '/dynamic/[slug]',
    },
    '/dynamic/[second]': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/dynamic/[second].json`,
      initialRevalidateSeconds: false,
      srcRoute: '/dynamic/[slug]',
    },
    // TODO: investigate index/index
    // '/index': {
    //   dataRoute: `/_next/data/${buildId}/index/index.json`,
    //   initialRevalidateSeconds: false,
    //   srcRoute: null,
    // },
    '/fallback-true/first': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/fallback-true/first.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 2,
      srcRoute: '/fallback-true/[slug]',
    },
    '/lang/de/about': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/lang/de/about.json`,
      initialRevalidateSeconds: false,
      srcRoute: '/lang/[lang]/about',
    },
    '/lang/en/about': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/lang/en/about.json`,
      initialRevalidateSeconds: false,
      srcRoute: '/lang/[lang]/about',
    },
    '/lang/es/about': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/lang/es/about.json`,
      initialRevalidateSeconds: false,
      srcRoute: '/lang/[lang]/about',
    },
    '/lang/fr/about': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/lang/fr/about.json`,
      initialRevalidateSeconds: false,
      srcRoute: '/lang/[lang]/about',
    },
    '/something': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/something.json`,
      initialRevalidateSeconds: false,
      srcRoute: null,
    },
    '/catchall/another/value': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/catchall/another/value.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 1,
      srcRoute: '/catchall/[...slug]',
    },
    '/catchall/first': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/catchall/first.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 1,
      srcRoute: '/catchall/[...slug]',
    },
    '/catchall/second': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/catchall/second.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 1,
      srcRoute: '/catchall/[...slug]',
    },
    '/catchall/hello/another': {
      allowHeader,
      dataRoute: `/_next/data/${buildId}/catchall/hello/another.json`,
      initialExpireSeconds: 31536000,
      initialRevalidateSeconds: 1,
      srcRoute: '/catchall/[...slug]',
    },
  })

  const navigateTest = (isDev = false) => {
    test('should navigate between pages successfully', async ({ browser }) => {
      // Parallel dev warmup has triggered JSON parsing failures that persist
      // for the lifetime of the server. Warm these routes serially so this
      // test can exercise navigation after compilation.
      const toBuild = [
        '/',
        '/another',
        '/something',
        '/normal',
        '/blog/post-1',
        '/blog/post-1/comment-1',
        '/catchall/first',
      ]

      for (const page of toBuild) {
        await render(page)
      }

      await openPage(browser, next, '/')
      let text = await readText(browser, 'p')
      expect(text).toMatch(/hello.*?world/)

      // go to /another
      async function goFromHomeToAnother() {
        await browser.evaluate('window.beforeAnother = true')
        await browser.locator('#another').click()
        await browser.locator('#home').waitFor({ timeout: 10_000 })
        text = await readText(browser, 'p')
        expect(await browser.evaluate('window.beforeAnother')).toBe(true)
        expect(text).toMatch(/hello.*?world/)
      }
      await goFromHomeToAnother()

      // go to /
      async function goFromAnotherToHome() {
        await browser.evaluate('window.didTransition = 1')
        await browser.locator('#home').click()
        await browser.locator('#another').waitFor({ timeout: 10_000 })
        text = await readText(browser, 'p')
        expect(text).toMatch(/hello.*?world/)
        expect(await browser.evaluate('window.didTransition')).toBe(1)
      }
      await goFromAnotherToHome()

      // Client-side SSG data caching test
      {
        // Let revalidation period lapse
        await waitFor(2000)

        // Trigger revalidation (visit page)
        await goFromHomeToAnother()
        const snapTime = await readText(browser, '#anotherTime')

        // Wait for revalidation to finish
        await waitFor(2000)

        // Re-visit page
        await goFromAnotherToHome()
        await goFromHomeToAnother()

        const nextTime = await readText(browser, '#anotherTime')
        // in dev the time should always differ as we don't cache
        // in production the time may differ or may not depending
        // on if fresh content beat the stale content
        if (isDev) {
          expect(snapTime).not.toMatch(nextTime)
        }
        // Reset to Home for next test
        await goFromAnotherToHome()
      }

      // go to /something
      await browser.locator('#something').click()
      await browser.locator('#home').waitFor({ timeout: 10_000 })
      text = await readText(browser, 'p')
      expect(text).toMatch(/hello.*?world/)
      expect(await browser.evaluate('window.didTransition')).toBe(1)

      // go to /
      await browser.locator('#home').click()
      await browser.locator('#post-1').waitFor({ timeout: 10_000 })

      // go to /blog/post-1
      await browser.locator('#post-1').click()
      await browser.locator('#home').waitFor({ timeout: 10_000 })
      text = await readText(browser, 'p')
      expect(text).toMatch(/Post:.*?post-1/)
      expect(await browser.evaluate('window.didTransition')).toBe(1)

      // go to /
      await browser.locator('#home').click()
      await browser.locator('#comment-1').waitFor({ timeout: 10_000 })

      // TODO: investigate index/index
      // go to /index
      // await browser.locator('#to-nested-index').click()
      // await browser.locator('#home').waitFor({ timeout: 10_000 })
      // text = await readText(browser, 'p')
      // expect(text).toMatch(/hello nested index/)

      // go to /
      // await browser.locator('#home').click()
      // await browser.locator('#comment-1').waitFor({ timeout: 10_000 })

      // go to /catchall-optional
      await browser.locator('#catchall-optional-root').click()
      await browser.locator('#home').waitFor({ timeout: 10_000 })
      text = await readText(browser, 'p')
      expect(text).toMatch(/Catch all: \[\]/)
      expect(await browser.evaluate('window.didTransition')).toBe(1)

      // go to /
      await browser.locator('#home').click()
      await browser.locator('#comment-1').waitFor({ timeout: 10_000 })

      // go to /dynamic/[first]
      await browser.locator('#dynamic-first').click()
      await browser.locator('#home').waitFor({ timeout: 10_000 })
      text = await readText(browser, '#param')
      expect(text).toMatch(/Hi \[first\]!/)
      expect(await browser.evaluate('window.didTransition')).toBe(1)

      // go to /
      await browser.locator('#home').click()
      await browser.locator('#comment-1').waitFor({ timeout: 10_000 })

      // go to /dynamic/[second]
      await browser.locator('#dynamic-second').click()
      await browser.locator('#home').waitFor({ timeout: 10_000 })
      text = await readText(browser, '#param')
      expect(text).toMatch(/Hi \[second\]!/)
      expect(await browser.evaluate('window.didTransition')).toBe(1)

      // go to /
      await browser.locator('#home').click()
      await browser.locator('#comment-1').waitFor({ timeout: 10_000 })

      // go to /catchall-explicit/[first]/[second]
      await browser.locator('#catchall-explicit-string').click()
      await browser.locator('#home').waitFor({ timeout: 10_000 })
      text = await readText(browser, '#catchall')
      expect(text).toMatch(/Hi \[first\] \[second\]/)
      expect(await browser.evaluate('window.didTransition')).toBe(1)

      // go to /
      await browser.locator('#home').click()
      await browser.locator('#comment-1').waitFor({ timeout: 10_000 })

      // go to /catchall-explicit/[first]/[second]
      await browser.locator('#catchall-explicit-object').click()
      await browser.locator('#home').waitFor({ timeout: 10_000 })
      text = await readText(browser, '#catchall')
      expect(text).toMatch(/Hi \[third\] \[fourth\]/)
      expect(await browser.evaluate('window.didTransition')).toBe(1)

      // go to /
      await browser.locator('#home').click()
      await browser.locator('#comment-1').waitFor({ timeout: 10_000 })

      // go to /catchall-optional/value
      await browser.locator('#catchall-optional-value').click()
      await browser.locator('#home').waitFor({ timeout: 10_000 })
      text = await readText(browser, 'p')
      expect(text).toMatch(/Catch all: \[value\]/)
      expect(await browser.evaluate('window.didTransition')).toBe(1)

      // go to /
      await browser.locator('#home').click()
      await browser.locator('#comment-1').waitFor({ timeout: 10_000 })

      // go to /blog/post-1/comment-1
      await browser.locator('#comment-1').click()
      await browser.locator('#home').waitFor({ timeout: 10_000 })
      text = await readText(browser, 'p:nth-child(2)')
      expect(text).toMatch(/Comment:.*?comment-1/)
      expect(await browser.evaluate('window.didTransition')).toBe(1)

      // go to /catchall/first
      await browser.locator('#home').click()
      await browser.locator('#to-catchall').waitFor({ timeout: 10_000 })
      await browser.locator('#to-catchall').click()
      await browser.locator('#catchall').waitFor({ timeout: 10_000 })
      text = await readText(browser, '#catchall')
      expect(text).toMatch(/Hi.*?first/)
      expect(await browser.evaluate('window.didTransition')).toBe(1)
    })
  }

  const runTests = (isDev: boolean, isDeploy: boolean) => {
    navigateTest(isDev)

    test('should respond with 405 for POST to static page', async () => {
      const res = await request('/', {
        method: 'POST',
      })
      expect(res.status).toBe(405)

      if (!isDeploy) {
        expect(await res.text()).toContain('Method Not Allowed')
      }
    })

    test('should SSR normal page correctly', async () => {
      const html = await render('/')
      expect(html).toMatch(/hello.*?world/)
    })

    test('should SSR incremental page correctly', async () => {
      const html = await render('/blog/post-1')

      const $ = cheerio.load(html)
      expect(JSON.parse($('#__NEXT_DATA__').text()).isFallback).toBe(false)
      expect(html).toMatch(/Post:.*?post-1/)
    })

    test('should SSR blocking path correctly (blocking)', async () => {
      const html = await render('/blocking-fallback/random-path')
      const $ = cheerio.load(html)
      expect(JSON.parse($('#__NEXT_DATA__').text()).isFallback).toBe(false)
      expect($('p').text()).toBe('Post: random-path')
    })

    test('should SSR blocking path correctly (pre-rendered)', async () => {
      const html = await render('/blocking-fallback-some/a')
      const $ = cheerio.load(html)
      expect(JSON.parse($('#__NEXT_DATA__').text()).isFallback).toBe(false)
      expect($('p').text()).toBe('Post: a')
    })

    test('should have gsp in __NEXT_DATA__', async () => {
      const html = await render('/')
      const $ = cheerio.load(html)
      expect(JSON.parse($('#__NEXT_DATA__').text()).gsp).toBe(true)
    })

    test('should not have gsp in __NEXT_DATA__ for non-GSP page', async () => {
      const html = await render('/normal')
      const $ = cheerio.load(html)
      expect('gsp' in JSON.parse($('#__NEXT_DATA__').text())).toBe(false)
    })

    test('should not supply query values to params or useRouter non-dynamic page SSR', async () => {
      const html = await render('/something?hello=world')
      const $ = cheerio.load(html)
      const query = $('#query').text()
      expect(JSON.parse(query)).toEqual({})
      const params = $('#params').text()
      expect(JSON.parse(params)).toEqual({})
    })

    test('should not supply query values to params in /_next/data request', async () => {
      const data = JSON.parse(await render(`/_next/data/${buildId}/something.json?hello=world`))
      expect(data.pageProps.params).toEqual({})
    })

    test('should not supply query values to params or useRouter dynamic page SSR', async () => {
      const html = await render('/blog/post-1?hello=world')
      const $ = cheerio.load(html)

      const params = $('#params').text()
      expect(JSON.parse(params)).toEqual({ post: 'post-1' })

      const query = $('#query').text()
      expect(JSON.parse(query)).toEqual({ post: 'post-1' })
    })

    test('should return data correctly', async () => {
      const data = JSON.parse(await render(`/_next/data/${buildId}/something.json`))
      expect(data.pageProps.world).toBe('world')
    })

    test('should return data correctly for dynamic page', async () => {
      const data = JSON.parse(await render(`/_next/data/${buildId}/blog/post-1.json`))
      expect(data.pageProps.post).toBe('post-1')
    })

    test('should return data correctly for dynamic page (non-seeded)', async () => {
      const data = JSON.parse(await render(`/_next/data/${buildId}/blog/post-3.json`))
      expect(data.pageProps.post).toBe('post-3')
    })

    if (!isDev) {
      test('should use correct caching headers for a revalidate page', async () => {
        const initialRes = await request('/')
        expectDirectives(
          initialRes.headers.get('cache-control'),
          isDeploy
            ? ['public', 'max-age=0', 'must-revalidate']
            : ['s-maxage=2', 'stale-while-revalidate=31535998']
        )
      })

      test('should use correct caching headers for a fallback-true page (prerendered)', async () => {
        const initialRes = await request('/fallback-true/first')
        expect(initialRes.status).toBe(200)
        expectDirectives(
          initialRes.headers.get('cache-control'),
          isDeploy
            ? ['public', 'max-age=0', 'must-revalidate']
            : ['s-maxage=2', 'stale-while-revalidate=31535998']
        )
        expect(await initialRes.text()).not.toContain('hi fallback')

        const dataRes = await request(`/_next/data/${buildId}/fallback-true/first.json`)
        expect(dataRes.status).toBe(200)
        expectDirectives(
          dataRes.headers.get('cache-control'),
          isDeploy
            ? ['public', 'max-age=0', 'must-revalidate']
            : ['s-maxage=2', 'stale-while-revalidate=31535998']
        )

        await retry(async () => {
          const finalRes = await request(`/fallback-true/first`)
          expect(finalRes.status).toBe(200)
          expectDirectives(
            finalRes.headers.get('cache-control'),
            isDeploy
              ? ['public', 'max-age=0', 'must-revalidate']
              : ['s-maxage=2', 'stale-while-revalidate=31535998']
          )
          expect(await finalRes.text()).not.toContain('hi fallback')
        })
      })

      test('should use correct caching headers for a fallback-true page (lazy)', async () => {
        const initialRes = await request('/fallback-true/second')
        expect(initialRes.status).toBe(200)
        expectDirectives(
          initialRes.headers.get('cache-control'),
          isDeploy
            ? ['public', 'max-age=0', 'must-revalidate']
            : ['private', 'no-cache', 'no-store', 'max-age=0', 'must-revalidate']
        )
        expect(await initialRes.text()).toContain('hi fallback')

        const dataRes = await request(`/_next/data/${buildId}/fallback-true/second.json`)
        expect(dataRes.status).toBe(200)
        expectDirectives(
          dataRes.headers.get('cache-control'),
          isDeploy
            ? ['public', 'max-age=0', 'must-revalidate']
            : ['s-maxage=2', 'stale-while-revalidate=31535998']
        )

        await retry(async () => {
          const finalRes = await request(`/fallback-true/second`)
          expect(finalRes.status).toBe(200)
          expectDirectives(
            finalRes.headers.get('cache-control'),
            isDeploy
              ? ['public', 'max-age=0', 'must-revalidate']
              : ['s-maxage=2', 'stale-while-revalidate=31535998']
          )
          expect(await finalRes.text()).not.toContain('hi fallback')
        })
      })
    }

    test('should navigate to a normal page and back', async ({ browser }) => {
      await openPage(browser, next, '/')
      let text = await readText(browser, 'p')
      expect(text).toMatch(/hello.*?world/)

      await browser.locator('#normal').click()
      await browser.locator('#normal-text').waitFor({ timeout: 10_000 })
      text = await readText(browser, '#normal-text')
      expect(text).toMatch(/a normal page/)
    })

    test('should parse query values on mount correctly', async ({ browser }) => {
      await openPage(browser, next, '/blog/post-1?another=value')
      const text = await readText(browser, '#query')
      expect(text).toMatch(/another.*?value/)
      expect(text).toMatch(/post.*?post-1/)
    })

    test('should reload page on failed data request', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.evaluate('window.beforeClick = "abc"')
      await browser.locator('#broken-post').click()
      await expect
        .poll(() => browser.evaluate('window.beforeClick ?? null'), { timeout: 3_000 })
        .not.toEqual('abc')
    })

    test('should SSR dynamic page with brackets in param as object', async () => {
      const html = await render('/dynamic/[first]')
      const $ = cheerio.load(html)
      expect($('#param').text()).toMatch(/Hi \[first\]!/)
    })

    test('should navigate to dynamic page with brackets in param as object', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await browser.locator('#dynamic-first').click()
      await browser.locator('#param').waitFor({ timeout: 10_000 })
      const value = await readText(browser, '#param')
      expect(value).toMatch(/Hi \[first\]!/)
    })

    test('should SSR dynamic page with brackets in param as string', async () => {
      const html = await render('/dynamic/[second]')
      const $ = cheerio.load(html)
      expect($('#param').text()).toMatch(/Hi \[second\]!/)
    })

    test('should navigate to dynamic page with brackets in param as string', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await browser.locator('#dynamic-second').click()
      await browser.locator('#param').waitFor({ timeout: 10_000 })
      const value = await readText(browser, '#param')
      expect(value).toMatch(/Hi \[second\]!/)
    })

    test('should not return data for fallback: false and missing dynamic page', async () => {
      const res1 = await request(`/_next/data/${buildId}/dynamic/oopsie.json`)
      expect(res1.status).toBe(404)

      await waitFor(500)

      const res2 = await request(`/_next/data/${buildId}/dynamic/oopsie.json`)
      expect(res2.status).toBe(404)

      await waitFor(500)

      const res3 = await request(`/_next/data/${buildId}/dynamic/oopsie.json`)
      expect(res3.status).toBe(404)
    })

    test('should server prerendered path correctly for SSG pages that starts with api-docs', async () => {
      const html = await render('/api-docs/first')
      const $ = cheerio.load(html)

      expect($('#api-docs').text()).toBe('API Docs')
      expect(JSON.parse($('#props').text())).toEqual({
        hello: 'world',
      })
    })

    test('should render correctly for SSG pages that starts with api-docs', async ({ browser }) => {
      await openPage(browser, next, '/api-docs/second')
      await browser.locator('#api-docs').waitFor({ timeout: 10_000 })

      expect(await readText(browser, '#api-docs')).toBe('API Docs')
      expect(JSON.parse(await readText(browser, '#props'))).toEqual({
        hello: 'world',
      })
    })

    test('should return data correctly for SSG pages that starts with api-docs', async () => {
      const data = await render(`/_next/data/${buildId}/api-docs/first.json`)
      const { pageProps } = JSON.parse(data)

      expect(pageProps).toEqual({
        hello: 'world',
      })
    })

    test('should SSR catch-all page with brackets in param as string', async () => {
      const html = await render('/catchall-explicit/[first]/[second]')
      const $ = cheerio.load(html)
      expect($('#catchall').text()).toMatch(/Hi \[first\] \[second\]/)
    })

    test('should navigate to catch-all page with brackets in param as string', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await browser.locator('#catchall-explicit-string').click()
      await browser.locator('#catchall').waitFor({ timeout: 10_000 })
      const value = await readText(browser, '#catchall')
      expect(value).toMatch(/Hi \[first\] \[second\]/)
    })

    test('should SSR catch-all page with brackets in param as object', async () => {
      const html = await render('/catchall-explicit/[third]/[fourth]')
      const $ = cheerio.load(html)
      expect($('#catchall').text()).toMatch(/Hi \[third\] \[fourth\]/)
    })

    test('should navigate to catch-all page with brackets in param as object', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await browser.locator('#catchall-explicit-object').click()
      await browser.locator('#catchall').waitFor({ timeout: 10_000 })
      const value = await readText(browser, '#catchall')
      expect(value).toMatch(/Hi \[third\] \[fourth\]/)
    })

    if (isNextStart) {
      // TODO: dev currently renders this page as blocking, meaning it shows the
      // server error instead of continuously retrying. Do we want to change this?
      test(
        'should reload page on failed data request, and retry',
        { skip: 'skipped in the source' },
        async ({ browser }) => {
          await openPage(browser, next, '/')
          await browser.evaluate('window.beforeClick = "abc"')
          await browser.locator('#broken-at-first-post').click()
          await expect
            .poll(() => browser.evaluate('window.beforeClick ?? null'), { timeout: 3_000 })
            .not.toEqual('abc')

          const text = await readText(browser, '#params')
          expect(text).toMatch(/post.*?post-999/)
        }
      )
    }

    test('should support prerendered catchall route', async () => {
      const html = await render('/catchall/another/value')
      const $ = cheerio.load(html)

      expect(JSON.parse(cheerio.load(html)('#__NEXT_DATA__').text()).isFallback).toBe(false)
      expect($('#catchall').text()).toMatch(/Hi.*?another value/)
    })

    test('should support lazy catchall route', async ({ browser }) => {
      const html = await render('/catchall/notreturnedinpaths')
      const $ = cheerio.load(html)
      expect($('#catchall').text()).toBe('fallback')

      // hydration
      await openPage(browser, next, '/catchall/delayby3s')

      const text1 = await readText(browser, '#catchall')
      expect(text1).toBe('fallback')

      await expect
        .poll(() => readText(browser, '#catchall'), { timeout: 30_000 })
        .toMatch(/Hi.*?delayby3s/)
    })

    test('should support nested lazy catchall route', async ({ browser }) => {
      // We will render fallback for a "lazy" route
      const html = await render('/catchall/notreturnedinpaths/nested')
      const $ = cheerio.load(html)
      expect($('#catchall').text()).toBe('fallback')

      // hydration
      await openPage(browser, next, '/catchall/delayby3s/nested')

      const text1 = await readText(browser, '#catchall')
      expect(text1).toBe('fallback')

      await expect
        .poll(() => readText(browser, '#catchall'), { timeout: 30_000 })
        .toMatch(/Hi.*?delayby3s nested/)
    })

    test('should support prerendered catchall-explicit route (nested)', async () => {
      const html = await render('/catchall-explicit/another/value')
      const $ = cheerio.load(html)

      expect(JSON.parse(cheerio.load(html)('#__NEXT_DATA__').text()).isFallback).toBe(false)
      expect($('#catchall').text()).toMatch(/Hi.*?another value/)
    })

    test('should support prerendered catchall-explicit route (single)', async () => {
      const html = await render('/catchall-explicit/second')
      const $ = cheerio.load(html)

      expect(JSON.parse(cheerio.load(html)('#__NEXT_DATA__').text()).isFallback).toBe(false)
      expect($('#catchall').text()).toMatch(/Hi.*?second/)
    })

    test('should handle fallback only page correctly HTML', async ({ browser }) => {
      await openPage(browser, next, '/fallback-only/first%2Fpost', {
        waitHydration: false,
      })

      const text = await readText(browser, 'p')
      expect(text).toContain('hi fallback')

      if (isDeploy) {
        // patchFile does not work with deploy tests
        return
      }

      await patchFile('resolve-static-props', '', async () => {
        // wait for fallback data to load
        await expect.poll(() => readText(browser, 'p'), { timeout: 30_000 }).toMatch(/Post/)

        // check fallback data
        const post = await readText(browser, 'p')
        const query = JSON.parse(await readText(browser, '#query'))
        const params = JSON.parse(await readText(browser, '#params'))

        expect(post).toContain('first/post')
        expect(params).toEqual({
          slug: 'first/post',
        })
        expect(query).toEqual(params)
      })
    })

    // patchFile does not work with deploy tests
    if (!isDeploy) {
      test('should handle fallback only page correctly data', async () => {
        await patchFile('resolve-static-props', '', async () => {
          const data = JSON.parse(
            await render(`/_next/data/${buildId}/fallback-only/second%2Fpost.json`)
          )

          expect(data.pageProps.params).toEqual({
            slug: 'second/post',
          })
        })
      })
    }

    test('should 404 for a missing catchall explicit route', async () => {
      const res = await request('/catchall-explicit/notreturnedinpaths')
      expect(res.status).toBe(404)
      const html = await res.text()
      expect(html).toMatch(/This page could not be found/)
    })

    test('should 404 for an invalid data url', async () => {
      const res = await request(`/_next/data/${buildId}`)

      // when deployed this will match due to `index.json` matching the
      // directory itself
      if (!isDeploy) {
        expect(res.status).toBe(404)
      }
    })

    test('should allow rewriting to SSG page with fallback: false', async () => {
      const html = await render('/about')
      expect(html).toMatch(/About:.*?en/)
    })

    test("should allow rewriting to SSG page with fallback: 'blocking'", async () => {
      const html = await render('/blocked-create')
      expect(html).toMatch(/Post:.*?blocked-create/)
    })

    test('should fetch /_next/data correctly with mismatched href and as', async ({ browser }) => {
      await openPage(browser, next, '/')

      if (!isDev) {
        await browser.evaluate(`document.querySelector('#to-rewritten-ssg').scrollIntoView()`)

        await expect
          .poll(
            async () => {
              const hrefs = await browser.evaluate<string[]>(`Object.keys(window.next.router.sdc)`)
              return hrefs.map((href) =>
                new URL(href).pathname.replace(/^\/_next\/data\/[^/]+/, '')
              )
            },
            { timeout: 30_000 }
          )
          .toContain('/lang/en/about.json')
      }
      await browser.evaluate('window.beforeNav = "hi"')
      await browser.locator('#to-rewritten-ssg').click()
      await browser.locator('#about').waitFor({ timeout: 10_000 })

      expect(await browser.evaluate('window.beforeNav')).toBe('hi')
      expect(await readText(browser, '#about')).toBe('About: en')
    })

    test('should not error when rewriting to fallback dynamic SSG page', async ({ browser }) => {
      const item = Math.round(Math.random() * 100)
      await openPage(browser, next, `/some-rewrite/${item}`)

      await expect
        .poll(() => readText(browser, 'p'), { timeout: 30_000 })
        .toMatch(new RegExp(`Post: post-${item}`))

      expect(JSON.parse(await readText(browser, '#params'))).toEqual({
        post: `post-${item}`,
      })
      expect(JSON.parse(await readText(browser, '#query'))).toEqual({
        post: `post-${item}`,
      })
    })

    test('should show warning when large amount of page data is returned', async () => {
      await render('/large-page-data')
      await expect
        .poll(cliOutput, { timeout: 30_000 })
        .toMatch(
          /Warning: data for page "\/large-page-data" is 256 kB which exceeds the threshold of 128 kB, this amount of data can reduce performance/
        )
      await render('/blocking-fallback/lots-of-data')
      await expect
        .poll(cliOutput, { timeout: 30_000 })
        .toMatch(
          /Warning: data for page "\/blocking-fallback\/\[slug\]" \(path "\/blocking-fallback\/lots-of-data"\) is 256 kB which exceeds the threshold of 128 kB, this amount of data can reduce performance/
        )
    })

    if (isNextDev) {
      test('should show warning every time page with large amount of page data is returned', async () => {
        await render('/large-page-data-ssr')
        await expect
          .poll(cliOutput, { timeout: 30_000 })
          .toMatch(
            /Warning: data for page "\/large-page-data-ssr" is 256 kB which exceeds the threshold of 128 kB, this amount of data can reduce performance/
          )

        const outputIndex = (await cliOutput()).length
        await render('/large-page-data-ssr')
        await expect
          .poll(async () => (await cliOutput()).slice(outputIndex), { timeout: 30_000 })
          .toMatch(
            /Warning: data for page "\/large-page-data-ssr" is 256 kB which exceeds the threshold of 128 kB, this amount of data can reduce performance/
          )
      })
    }

    if (isNextStart) {
      test('should only show warning once per page when large amount of page data is returned', async () => {
        await render('/large-page-data-ssr')
        await expect
          .poll(cliOutput, { timeout: 30_000 })
          .toMatch(
            /Warning: data for page "\/large-page-data-ssr" is 256 kB which exceeds the threshold of 128 kB, this amount of data can reduce performance/
          )

        const outputIndex = (await cliOutput()).length
        await render('/large-page-data-ssr')
        expect((await cliOutput()).slice(outputIndex)).not.toContain('Warning: data for page')
      })
    }

    if (isNextDev) {
      test('should not show warning from url prop being returned', async () => {
        await patchFile(
          'pages/url-prop.js',
          `
        export async function getStaticProps() {
          return {
            props: {
              url: 'something'
            }
          }
        }

        export default ({ url }) => <p>url: {url}</p>
      `,
          async () =>
            retry(async () => {
              const html = await render('/url-prop')
              expect(await cliOutput()).not.toMatch(
                /The prop `url` is a reserved prop in Next.js for legacy reasons and will be overridden on page \/url-prop/
              )
              expect(html).toMatch(/url:.*?something/)
            })
        )
      })

      test('should always show fallback for page not in getStaticPaths', async () => {
        const html = await render('/blog/post-321')
        const $ = cheerio.load(html)
        expect(JSON.parse($('#__NEXT_DATA__').text()).isFallback).toBe(true)

        // make another request to ensure it still is
        const html2 = await render('/blog/post-321')
        const $2 = cheerio.load(html2)
        expect(JSON.parse($2('#__NEXT_DATA__').text()).isFallback).toBe(true)
      })

      test('should not show fallback for page in getStaticPaths', async () => {
        const html = await render('/blog/post-1')
        const $ = cheerio.load(html)
        expect(JSON.parse($('#__NEXT_DATA__').text()).isFallback).toBe(false)

        // make another request to ensure it's still not
        const html2 = await render('/blog/post-1')
        const $2 = cheerio.load(html2)
        expect(JSON.parse($2('#__NEXT_DATA__').text()).isFallback).toBe(false)
      })

      test('should never show fallback for page not in getStaticPaths when blocking', async () => {
        const html = await render('/blocking-fallback-some/asf')
        const $ = cheerio.load(html)
        expect(JSON.parse($('#__NEXT_DATA__').text()).isFallback).toBe(false)

        // make another request to ensure it still is
        const html2 = await render('/blocking-fallback-some/asf')
        const $2 = cheerio.load(html2)
        expect(JSON.parse($2('#__NEXT_DATA__').text()).isFallback).toBe(false)
      })

      test('should not show fallback for page in getStaticPaths when blocking', async () => {
        const html = await render('/blocking-fallback-some/b')
        const $ = cheerio.load(html)
        expect(JSON.parse($('#__NEXT_DATA__').text()).isFallback).toBe(false)

        // make another request to ensure it's still not
        const html2 = await render('/blocking-fallback-some/b')
        const $2 = cheerio.load(html2)
        expect(JSON.parse($2('#__NEXT_DATA__').text()).isFallback).toBe(false)
      })

      test('should always call getStaticProps without caching in dev', async () => {
        const initialRes = await request('/something')
        expect(isCachingHeader(initialRes.headers.get('cache-control'))).toBe(false)
        const initialHtml = await initialRes.text()
        expect(initialHtml).toMatch(/hello.*?world/)

        const newRes = await request('/something')
        expect(isCachingHeader(newRes.headers.get('cache-control'))).toBe(false)
        const newHtml = await newRes.text()
        expect(newHtml).toMatch(/hello.*?world/)
        expect(initialHtml !== newHtml).toBe(true)

        const newerRes = await request('/something')
        expect(isCachingHeader(newerRes.headers.get('cache-control'))).toBe(false)
        const newerHtml = await newerRes.text()
        expect(newerHtml).toMatch(/hello.*?world/)
        expect(newHtml !== newerHtml).toBe(true)
      })

      test('should error on bad object from getStaticProps', async () => {
        await patchFile(
          'pages/index.js',
          (content) => content!.replace(/\/\/ bad-prop/, 'another: true,'),
          async () =>
            retry(async () => {
              const html = await render('/')
              expect(html).toMatch(/Additional keys were returned/)
            })
        )
      })

      test('should error on dynamic page without getStaticPaths', async () => {
        await patchFile(
          'pages/temp/[slug].js',
          `
          export async function getStaticProps() {
            return {
              props: {
                hello: 'world'
              }
            }
          }
          export default () => 'oops'
        `,
          async () =>
            retry(async () => {
              const html = await render('/temp/hello')
              expect(html).toMatch(
                /getStaticPaths is required for dynamic SSG pages and is missing for/
              )
            })
        )
      })

      test('should error on dynamic page without getStaticPaths returning fallback property', async () => {
        await patchFile(
          'pages/temp2/[slug].js',
          `
          export async function getStaticPaths() {
            return {
              paths: []
            }
          }
          export async function getStaticProps() {
            return {
              props: {
                hello: 'world'
              }
            }
          }
          export default () => 'oops'
        `,
          async () =>
            retry(async () => {
              const html = await render('/temp2/hello')
              expect(html).toMatch(/`fallback` key must be returned from/)
            })
        )
      })

      test('should not re-call getStaticProps when updating query', async ({ browser }) => {
        await openPage(browser, next, '/something?hello=world')
        await waitFor(2000)

        const query = await readText(browser, '#query')
        expect(JSON.parse(query)).toEqual({ hello: 'world' })

        const {
          props: {
            pageProps: { random: initialRandom },
          },
        } = await browser.evaluate<{ props: { pageProps: { random: number } } }>(
          'window.__NEXT_DATA__'
        )

        const curRandom = await readText(browser, '#random')
        expect(curRandom).toBe(initialRandom + '')
      })

      test('should show fallback before invalid JSON is returned from getStaticProps', async () => {
        const html = await render('/non-json/foobar')
        expect(html).toContain('"isFallback":true')
      })

      test('should not fallback before invalid JSON is returned from getStaticProps when blocking fallback', async () => {
        const html = await render('/non-json-blocking/foobar')
        expect(html).toContain('"isFallback":false')
      })

      test('should show error for invalid JSON returned from getStaticProps on SSR', async ({
        browser,
      }) => {
        await openPage(browser, next, '/non-json/direct')

        // FIXME: enable this
        // expect(await getRedboxHeader(browser)).toMatch(
        //   /Error serializing `.time` returned from `getStaticProps`/
        // )

        // FIXME: disable this
        await overlay(browser).waitForRedbox()
        expect(await overlay(browser).getRedboxHeader()).toMatch(/Failed to load static props/)
      })

      test('should show error for invalid JSON returned from getStaticProps on CST', async ({
        browser,
      }) => {
        await openPage(browser, next, '/')
        await browser.locator('#non-json').click()

        // FIXME: enable this
        // expect(await getRedboxHeader(browser)).toMatch(
        //   /Error serializing `.time` returned from `getStaticProps`/
        // )

        // FIXME: disable this
        await overlay(browser).waitForRedbox()
        expect(await overlay(browser).getRedboxHeader()).toMatch(/Failed to load static props/)
      })

      test('should not contain headers already sent error', async () => {
        await render('/fallback-only/some-fallback-post')
        expect(await cliOutput()).not.toContain('ERR_HTTP_HEADERS_SENT')
      })
    } else {
      test('should use correct caching headers for a no-revalidate page', async () => {
        const initialRes = await request('/something')
        expectDirectives(
          initialRes.headers.get('cache-control'),
          isDeploy ? ['public', 'max-age=0', 'must-revalidate'] : ['s-maxage=31536000']
        )
        const initialHtml = await initialRes.text()
        expect(initialHtml).toMatch(/hello.*?world/)
      })

      test('should not show error for invalid JSON returned from getStaticProps on SSR', async ({
        browser,
      }) => {
        await openPage(browser, next, '/non-json/direct')

        await expect
          .poll(() => browser.evaluate('document.getElementsByTagName(\"body\")[0].innerText'), {
            timeout: 30_000,
          })
          .toMatch(/hello /)
      })

      test('should not show error for invalid JSON returned from getStaticProps on CST', async ({
        browser,
      }) => {
        await openPage(browser, next, '/')
        await browser.locator('#non-json').click()
        await expect
          .poll(() => browser.evaluate('document.getElementsByTagName(\"body\")[0].innerText'), {
            timeout: 30_000,
          })
          .toMatch(/hello /)
      })

      if (isNextStart && !isDeploy) {
        test('outputs dataRoutes in routes-manifest correctly', async () => {
          const { dataRoutes } = JSON.parse(
            await next.call<string>('readFile', '.next/routes-manifest.json')
          )

          for (const route of dataRoutes) {
            route.dataRouteRegex = normalizeRegEx(route.dataRouteRegex)
          }

          expect(dataRoutes).toEqual([
            {
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/index\\.json$`
              ),
              page: '/',
            },
            {
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/another\\.json$`
              ),
              page: '/another',
            },
            {
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/api\\-docs\\/(.+?)\\.json$`
              ),
              namedDataRouteRegex: `^/_next/data/${escapeRegex(
                buildId
              )}/api\\-docs/(?<nxtPslug>.+?)\\.json$`,
              page: '/api-docs/[...slug]',
              routeKeys: {
                nxtPslug: 'nxtPslug',
              },
            },
            {
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/bad-gssp\\.json$`
              ),
              page: '/bad-gssp',
            },
            {
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/bad-ssr\\.json$`
              ),
              page: '/bad-ssr',
            },
            {
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(
                  buildId
                )}\\/blocking\\-fallback\\/([^\\/]+?)\\.json$`
              ),
              namedDataRouteRegex: `^/_next/data/${escapeRegex(
                buildId
              )}/blocking\\-fallback/(?<nxtPslug>[^/]+?)\\.json$`,
              page: '/blocking-fallback/[slug]',
              routeKeys: { nxtPslug: 'nxtPslug' },
            },
            {
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(
                  buildId
                )}\\/blocking\\-fallback\\-once\\/([^\\/]+?)\\.json$`
              ),
              namedDataRouteRegex: `^/_next/data/${escapeRegex(
                buildId
              )}/blocking\\-fallback\\-once/(?<nxtPslug>[^/]+?)\\.json$`,
              page: '/blocking-fallback-once/[slug]',
              routeKeys: { nxtPslug: 'nxtPslug' },
            },
            {
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(
                  buildId
                )}\\/blocking\\-fallback\\-some\\/([^\\/]+?)\\.json$`
              ),
              namedDataRouteRegex: `^/_next/data/${escapeRegex(
                buildId
              )}/blocking\\-fallback\\-some/(?<nxtPslug>[^/]+?)\\.json$`,
              page: '/blocking-fallback-some/[slug]',
              routeKeys: { nxtPslug: 'nxtPslug' },
            },
            {
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/blog\\.json$`
              ),
              page: '/blog',
            },
            {
              namedDataRouteRegex: `^/_next/data/${escapeRegex(
                buildId
              )}/blog/(?<nxtPpost>[^/]+?)\\.json$`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/blog\\/([^\\/]+?)\\.json$`
              ),
              page: '/blog/[post]',
              routeKeys: {
                nxtPpost: 'nxtPpost',
              },
            },
            {
              namedDataRouteRegex: `^/_next/data/${escapeRegex(
                buildId
              )}/blog/(?<nxtPpost>[^/]+?)/(?<nxtPcomment>[^/]+?)\\.json$`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(
                  buildId
                )}\\/blog\\/([^\\/]+?)\\/([^\\/]+?)\\.json$`
              ),
              page: '/blog/[post]/[comment]',
              routeKeys: {
                nxtPpost: 'nxtPpost',
                nxtPcomment: 'nxtPcomment',
              },
            },
            {
              namedDataRouteRegex: `^/_next/data/${escapeRegex(
                buildId
              )}/catchall/(?<nxtPslug>.+?)\\.json$`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/catchall\\/(.+?)\\.json$`
              ),
              page: '/catchall/[...slug]',
              routeKeys: {
                nxtPslug: 'nxtPslug',
              },
            },
            {
              namedDataRouteRegex: `^/_next/data/${escapeRegex(
                buildId
              )}/catchall\\-explicit/(?<nxtPslug>.+?)\\.json$`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/catchall\\-explicit\\/(.+?)\\.json$`
              ),
              page: '/catchall-explicit/[...slug]',
              routeKeys: {
                nxtPslug: 'nxtPslug',
              },
            },
            {
              namedDataRouteRegex: `^/_next/data/${escapeRegex(
                buildId
              )}/catchall\\-optional(?:/(?<nxtPslug>.+?))?\\.json$`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(
                  buildId
                )}\\/catchall\\-optional(?:\\/(.+?))?\\.json$`
              ),
              page: '/catchall-optional/[[...slug]]',
              routeKeys: {
                nxtPslug: 'nxtPslug',
              },
            },
            {
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/default-revalidate\\.json$`
              ),
              page: '/default-revalidate',
            },
            {
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/dynamic\\/([^\\/]+?)\\.json$`
              ),
              namedDataRouteRegex: `^/_next/data/${escapeRegex(
                buildId
              )}/dynamic/(?<nxtPslug>[^/]+?)\\.json$`,
              page: '/dynamic/[slug]',
              routeKeys: {
                nxtPslug: 'nxtPslug',
              },
            },
            {
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/fallback\\-only\\/([^\\/]+?)\\.json$`
              ),
              namedDataRouteRegex: `^/_next/data/${escapeRegex(
                buildId
              )}/fallback\\-only/(?<nxtPslug>[^/]+?)\\.json$`,
              page: '/fallback-only/[slug]',
              routeKeys: {
                nxtPslug: 'nxtPslug',
              },
            },
            // TODO: investigate index/index
            // {
            //   dataRouteRegex: normalizeRegEx(
            //     `^\\/_next\\/data\\/${escapeRegex(
            //       buildId
            //     )}\\/index\\/index\\.json$`
            //   ),
            //   page: '/index',
            // },
            {
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/fallback\\-true\\/([^\\/]+?)\\.json$`
              ),
              namedDataRouteRegex: `^/_next/data/${escapeRegex(buildId)}/fallback\\-true/(?<nxtPslug>[^/]+?)\\.json$`,
              page: '/fallback-true/[slug]',
              routeKeys: {
                nxtPslug: 'nxtPslug',
              },
            },
            {
              namedDataRouteRegex: `^/_next/data/${escapeRegex(
                buildId
              )}/lang/(?<nxtPlang>[^/]+?)/about\\.json$`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/lang\\/([^\\/]+?)\\/about\\.json$`
              ),
              page: '/lang/[lang]/about',
              routeKeys: {
                nxtPlang: 'nxtPlang',
              },
            },
            {
              dataRouteRegex: `^\\/_next\\/data\\/${escapeRegex(
                buildId
              )}\\/large-page-data\\.json$`,
              page: '/large-page-data',
            },
            {
              dataRouteRegex: `^\\/_next\\/data\\/${escapeRegex(
                buildId
              )}\\/large-page-data-ssr\\.json$`,
              page: '/large-page-data-ssr',
            },
            {
              namedDataRouteRegex: `^/_next/data/${escapeRegex(
                buildId
              )}/non\\-json/(?<nxtPp>[^/]+?)\\.json$`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/non\\-json\\/([^\\/]+?)\\.json$`
              ),
              page: '/non-json/[p]',
              routeKeys: {
                nxtPp: 'nxtPp',
              },
            },
            {
              namedDataRouteRegex: `^/_next/data/${escapeRegex(
                buildId
              )}/non\\-json\\-blocking/(?<nxtPp>[^/]+?)\\.json$`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(
                  buildId
                )}\\/non\\-json\\-blocking\\/([^\\/]+?)\\.json$`
              ),
              page: '/non-json-blocking/[p]',
              routeKeys: {
                nxtPp: 'nxtPp',
              },
            },
            {
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/preview\\.json$`
              ),
              page: '/preview',
            },
            {
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/something\\.json$`
              ),
              page: '/something',
            },
            {
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/ssr\\.json$`
              ),
              page: '/ssr',
            },
            {
              namedDataRouteRegex: `^/_next/data/${escapeRegex(
                buildId
              )}/user/(?<nxtPuser>[^/]+?)/profile\\.json$`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapeRegex(buildId)}\\/user\\/([^\\/]+?)\\/profile\\.json$`
              ),
              page: '/user/[user]/profile',
              routeKeys: {
                nxtPuser: 'nxtPuser',
              },
            },
          ])
        })

        test('outputs a prerender-manifest correctly', async () => {
          const manifest = JSON.parse(
            await next.call<string>('readFile', '.next/prerender-manifest.json')
          )
          const escapedBuildId = escapeRegex(buildId)

          Object.keys(manifest.dynamicRoutes).forEach((key) => {
            const item = manifest.dynamicRoutes[key]

            if (item.dataRouteRegex) {
              item.dataRouteRegex = normalizeRegEx(item.dataRouteRegex)
            }
            if (item.routeRegex) {
              item.routeRegex = normalizeRegEx(item.routeRegex)
            }
          })

          expect(manifest.version).toBe(4)
          expect(manifest.routes).toEqual(
            Object.fromEntries(
              Object.entries(expectedManifestRoutes()).map(([pathname, route]) => [
                pathname,
                {
                  ...route,
                  ...completeStaticPageClassification,
                },
              ])
            )
          )
          expect(manifest.dynamicRoutes).toEqual({
            '/api-docs/[...slug]': {
              ...initialStaticFallbackClassification,
              dataRoute: `/_next/data/${buildId}/api-docs/[...slug].json`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapedBuildId}\\/api\\-docs\\/(.+?)\\.json$`
              ),
              fallback: '/api-docs/[...slug].html',
              routeRegex: normalizeRegEx(`^\\/api\\-docs\\/(.+?)(?:\\/)?$`),
              allowHeader,
            },
            '/blocking-fallback-once/[slug]': {
              ...emptyBlockingPageClassification,
              dataRoute: `/_next/data/${buildId}/blocking-fallback-once/[slug].json`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapedBuildId}\\/blocking\\-fallback\\-once\\/([^\\/]+?)\\.json$`
              ),
              fallback: null,
              routeRegex: normalizeRegEx('^\\/blocking\\-fallback\\-once\\/([^\\/]+?)(?:\\/)?$'),
              allowHeader,
            },
            '/blocking-fallback-some/[slug]': {
              ...emptyBlockingPageClassification,
              dataRoute: `/_next/data/${buildId}/blocking-fallback-some/[slug].json`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapedBuildId}\\/blocking\\-fallback\\-some\\/([^\\/]+?)\\.json$`
              ),
              fallback: null,
              routeRegex: normalizeRegEx('^\\/blocking\\-fallback\\-some\\/([^\\/]+?)(?:\\/)?$'),
              allowHeader,
            },
            '/blocking-fallback/[slug]': {
              ...emptyBlockingPageClassification,
              dataRoute: `/_next/data/${buildId}/blocking-fallback/[slug].json`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapedBuildId}\\/blocking\\-fallback\\/([^\\/]+?)\\.json$`
              ),
              fallback: null,
              routeRegex: normalizeRegEx('^\\/blocking\\-fallback\\/([^\\/]+?)(?:\\/)?$'),
              allowHeader,
            },
            '/blog/[post]': {
              ...initialStaticFallbackClassification,
              fallback: '/blog/[post].html',
              dataRoute: `/_next/data/${buildId}/blog/[post].json`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapedBuildId}\\/blog\\/([^\\/]+?)\\.json$`
              ),
              routeRegex: normalizeRegEx('^\\/blog\\/([^\\/]+?)(?:\\/)?$'),
              allowHeader,
            },
            '/blog/[post]/[comment]': {
              ...initialStaticFallbackClassification,
              fallback: '/blog/[post]/[comment].html',
              dataRoute: `/_next/data/${buildId}/blog/[post]/[comment].json`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapedBuildId}\\/blog\\/([^\\/]+?)\\/([^\\/]+?)\\.json$`
              ),
              routeRegex: normalizeRegEx('^\\/blog\\/([^\\/]+?)\\/([^\\/]+?)(?:\\/)?$'),
              allowHeader,
            },
            '/dynamic/[slug]': {
              dataRoute: `/_next/data/${buildId}/dynamic/[slug].json`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapedBuildId}\\/dynamic\\/([^\\/]+?)\\.json$`
              ),
              fallback: false,
              routeRegex: normalizeRegEx(`^\\/dynamic\\/([^\\/]+?)(?:\\/)?$`),
              allowHeader,
            },
            '/fallback-only/[slug]': {
              ...initialStaticFallbackClassification,
              dataRoute: `/_next/data/${buildId}/fallback-only/[slug].json`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapedBuildId}\\/fallback\\-only\\/([^\\/]+?)\\.json$`
              ),
              fallback: '/fallback-only/[slug].html',
              routeRegex: normalizeRegEx('^\\/fallback\\-only\\/([^\\/]+?)(?:\\/)?$'),
              allowHeader,
            },
            '/fallback-true/[slug]': {
              ...initialStaticFallbackClassification,
              allowHeader,
              dataRoute: `/_next/data/${buildId}/fallback-true/[slug].json`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapedBuildId}\\/fallback\\-true\\/([^\\/]+?)\\.json$`
              ),
              fallback: '/fallback-true/[slug].html',
              routeRegex: normalizeRegEx('^\\/fallback\\-true\\/([^\\/]+?)(?:\\/)?$'),
            },
            '/lang/[lang]/about': {
              dataRoute: `/_next/data/${buildId}/lang/[lang]/about.json`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapedBuildId}\\/lang\\/([^\\/]+?)\\/about\\.json$`
              ),
              fallback: false,
              routeRegex: normalizeRegEx('^\\/lang\\/([^\\/]+?)\\/about(?:\\/)?$'),
              allowHeader,
            },
            '/non-json-blocking/[p]': {
              ...emptyBlockingPageClassification,
              dataRoute: `/_next/data/${buildId}/non-json-blocking/[p].json`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapedBuildId}\\/non\\-json\\-blocking\\/([^\\/]+?)\\.json$`
              ),
              fallback: null,
              routeRegex: normalizeRegEx('^\\/non\\-json\\-blocking\\/([^\\/]+?)(?:\\/)?$'),
              allowHeader,
            },
            '/non-json/[p]': {
              ...initialStaticFallbackClassification,
              dataRoute: `/_next/data/${buildId}/non-json/[p].json`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapedBuildId}\\/non\\-json\\/([^\\/]+?)\\.json$`
              ),
              fallback: '/non-json/[p].html',
              routeRegex: normalizeRegEx('^\\/non\\-json\\/([^\\/]+?)(?:\\/)?$'),
              allowHeader,
            },
            '/user/[user]/profile': {
              ...initialStaticFallbackClassification,
              fallback: '/user/[user]/profile.html',
              dataRoute: `/_next/data/${buildId}/user/[user]/profile.json`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapedBuildId}\\/user\\/([^\\/]+?)\\/profile\\.json$`
              ),
              routeRegex: normalizeRegEx(`^\\/user\\/([^\\/]+?)\\/profile(?:\\/)?$`),
              allowHeader,
            },

            '/catchall/[...slug]': {
              ...initialStaticFallbackClassification,
              fallback: '/catchall/[...slug].html',
              routeRegex: normalizeRegEx('^\\/catchall\\/(.+?)(?:\\/)?$'),
              dataRoute: `/_next/data/${buildId}/catchall/[...slug].json`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapedBuildId}\\/catchall\\/(.+?)\\.json$`
              ),
              allowHeader,
            },
            '/catchall-optional/[[...slug]]': {
              dataRoute: `/_next/data/${buildId}/catchall-optional/[[...slug]].json`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapedBuildId}\\/catchall\\-optional(?:\\/(.+?))?\\.json$`
              ),
              fallback: false,
              routeRegex: normalizeRegEx('^\\/catchall\\-optional(?:\\/(.+?))?(?:\\/)?$'),
              allowHeader,
            },
            '/catchall-explicit/[...slug]': {
              dataRoute: `/_next/data/${buildId}/catchall-explicit/[...slug].json`,
              dataRouteRegex: normalizeRegEx(
                `^\\/_next\\/data\\/${escapedBuildId}\\/catchall\\-explicit\\/(.+?)\\.json$`
              ),
              fallback: false,
              routeRegex: normalizeRegEx('^\\/catchall\\-explicit\\/(.+?)(?:\\/)?$'),
              allowHeader,
            },
          })
        })

        test('outputs prerendered files correctly', async () => {
          const routes = ['/another', '/something', '/blog/post-1', '/blog/post-2/comment-2']

          for (const route of routes) {
            await next.call<string>('readFile', join('.next/server/pages', `${route}.html`))
            await next.call<string>('readFile', join('.next/server/pages', `${route}.json`))
          }
        })

        test('should handle de-duping correctly', async () => {
          let vals = new Array(10).fill(null)

          // use data route so we don't get the fallback
          vals = await Promise.all(
            vals.map(() => render(`/_next/data/${buildId}/blog/post-10.json`))
          )
          const val = vals[0]

          expect(JSON.parse(val).pageProps.post).toBe('post-10')
          expect(new Set(vals).size).toBe(1)
        })
      }

      test('should not revalidate when set to false', async () => {
        const route = '/something'
        const initialHtml = await render(route)
        let newHtml = await render(route)
        expect(initialHtml).toBe(newHtml)

        newHtml = await render(route)
        expect(initialHtml).toBe(newHtml)

        newHtml = await render(route)
        expect(initialHtml).toBe(newHtml)
      })

      if (!isDeploy) {
        // we can't guarantee cache time for deploy
        test('should not revalidate when set to false in blocking fallback mode', async () => {
          const route = '/blocking-fallback-once/test-no-revalidate'

          const initialHtml = await render(route)
          let newHtml = await render(route)
          expect(initialHtml).toBe(newHtml)

          newHtml = await render(route)
          expect(initialHtml).toBe(newHtml)

          newHtml = await render(route)
          expect(initialHtml).toBe(newHtml)
        })
      }

      test('should not throw error for on-demand revalidate for SSR path', async () => {
        const res = await manualRevalidate({ pathname: '/ssr' })

        expect(res.status).toBe(200)
        expect(stripAnsi(await cliOutput())).not.toContain('hasHeader')
      })

      test('should revalidate on-demand revalidate with preview cookie', async () => {
        const initialRes = await request('/preview')
        expect(initialRes.status).toBe(200)

        const initial$ = cheerio.load(await initialRes.text())
        const initialProps = JSON.parse(initial$('#props').text())

        expect(initialProps).toEqual({
          preview: false,
          previewData: null,
        })

        const previewRes = await request('/api/enable')
        let previewCookie = ''

        expect(previewRes.headers.get('set-cookie')).toMatch(
          /(__prerender_bypass|__next_preview_data)/
        )

        previewRes.headers
          .get('set-cookie')!
          .split(',')
          .forEach((s) => {
            const c = cookie.parse(s)
            const isBypass = c.__prerender_bypass

            if (isBypass || c.__next_preview_data) {
              if (previewCookie) previewCookie += '; '

              previewCookie += `${
                isBypass ? '__prerender_bypass' : '__next_preview_data'
              }=${c[isBypass ? '__prerender_bypass' : '__next_preview_data']}`
            }
          })

        const apiRes = await manualRevalidate(
          { pathname: '/preview' },
          {
            headers: {
              cookie: previewCookie,
            },
          }
        )

        expect(apiRes.status).toBe(200)
        expect(await apiRes.json()).toEqual({ revalidated: true })

        const postRevalidateRes = await request('/preview')
        expect(initialRes.status).toBe(200)

        const postRevalidate$ = cheerio.load(await postRevalidateRes.text())
        const postRevalidateProps = JSON.parse(postRevalidate$('#props').text())

        expect(postRevalidateProps).toEqual({
          preview: false,
          previewData: null,
        })
      })

      test('should handle revalidating HTML correctly', async () => {
        const route = '/blog/post-2/comment-2'
        const initialHtml = await render(route)
        expect(initialHtml).toMatch(/Post:.*?post-2/)
        expect(initialHtml).toMatch(/Comment:.*?comment-2/)

        let newHtml = await render(route)
        expect(newHtml).toMatch(/Post:.*?post-2/)
        expect(newHtml).toMatch(/Comment:.*?comment-2/)

        await retry(async () => {
          newHtml = await render(route)
          expect(newHtml).not.toBe(initialHtml)
        }, 10_000)

        expect(newHtml === initialHtml).toBe(false)
        expect(newHtml).toMatch(/Post:.*?post-2/)
        expect(newHtml).toMatch(/Comment:.*?comment-2/)
      })

      test('should handle revalidating JSON correctly', async () => {
        const route = `/_next/data/${buildId}/blog/post-2/comment-3.json`
        const initialRes = await request(route)
        const initialJson = await initialRes.text()
        expect(initialRes.headers.get('Content-Length')).toBeDefined()
        expect(initialRes.headers.get('ETag')).toBeDefined()
        expect(initialJson).toMatch(/post-2/)
        expect(initialJson).toMatch(/comment-3/)

        let newJson = await render(route)

        if (!isDeploy) {
          // we can't guarantee cache time on deploy
          expect(newJson).toBe(initialJson)
        }

        await retry(async () => {
          const newRes = await request(route)
          expect(newRes.headers.get('Content-Length')).toBeDefined()
          expect(newRes.headers.get('ETag')).toBeDefined()
          newJson = await newRes.text()
          expect(newJson).not.toBe(initialJson)
        }, 10_000)

        expect(newJson === initialJson).toBe(false)
        expect(newJson).toMatch(/post-2/)
        expect(newJson).toMatch(/comment-3/)
      })

      test('should handle revalidating HTML correctly with blocking', async () => {
        const route = '/blocking-fallback/pewpew'
        const initialHtml = await render(route)
        expect(initialHtml).toMatch(/Post:.*?pewpew/)

        let newHtml = await render(route)

        if (!isDeploy) {
          // we can't guarantee the cache timing on deployment
          expect(newHtml).toBe(initialHtml)
        }
        await retry(async () => {
          newHtml = await render(route)
          expect(newHtml).not.toBe(initialHtml)
        }, 10_000)

        expect(newHtml === initialHtml).toBe(false)
        expect(newHtml).toMatch(/Post:.*?pewpew/)
      })

      test('should handle revalidating JSON correctly with blocking', async () => {
        const route = `/_next/data/${buildId}/blocking-fallback/pewpewdata.json`
        const initialJson = await render(route)
        expect(initialJson).toMatch(/pewpewdata/)

        let newJson = await render(route)

        if (!isDeploy) {
          // we can't guarantee the cache on deploy
          expect(newJson).toBe(initialJson)
        }
        await retry(async () => {
          newJson = await render(route)
          expect(newJson).not.toBe(initialJson)
        }, 10_000)

        expect(newJson === initialJson).toBe(false)
        expect(newJson).toMatch(/pewpewdata/)
      })

      test('should handle revalidating HTML correctly with blocking and seed', async () => {
        const route = '/blocking-fallback/a'
        const initialRes = await request(route)
        const initialHtml = await initialRes.text()
        expect(initialRes.headers.get('Content-Length')).toBeDefined()
        expect(initialRes.headers.get('ETag')).toBeDefined()
        const $initial = cheerio.load(initialHtml)
        expect($initial('p').text()).toBe('Post: a')

        let newHtml = await render(route)

        if (!isDeploy) {
          // we can't guarantee the cache time on deploy
          expect(newHtml).toBe(initialHtml)
        }

        await retry(async () => {
          const newRes = await request(route)
          expect(newRes.headers.get('Content-Length')).toBeDefined()
          expect(newRes.headers.get('ETag')).toBeDefined()
          newHtml = await newRes.text()
          expect(newHtml).not.toBe(initialHtml)
        }, 10_000)

        expect(newHtml === initialHtml).toBe(false)
        const $new = cheerio.load(newHtml)
        expect($new('p').text()).toBe('Post: a')
      })

      test('should handle revalidating JSON correctly with blocking and seed', async () => {
        const route = `/_next/data/${buildId}/blocking-fallback/b.json`
        const initialJson = await render(route)
        expect(JSON.parse(initialJson)).toMatchObject({
          pageProps: { params: { slug: 'b' } },
        })

        let newJson = await render(route)

        if (!isDeploy) {
          // we can't guarantee the cache time on deploy
          expect(newJson).toBe(initialJson)
        }
        await retry(async () => {
          newJson = await render(route)
          expect(newJson).not.toBe(initialJson)
        }, 10_000)

        expect(newJson === initialJson).toBe(false)
        expect(JSON.parse(newJson)).toMatchObject({
          pageProps: { params: { slug: 'b' } },
        })
      })

      test('should not fetch prerender data on mount', async ({ browser }) => {
        await openPage(browser, next, '/blog/post-100')
        await browser.evaluate('window.thisShouldStay = true')
        await waitFor(2 * 1000)
        const val = await browser.evaluate('window.thisShouldStay')
        expect(val).toBe(true)
      })

      test('should not error when flushing cache files', async () => {
        await request('/user/user-1/profile')
        await waitFor(500)
        expect(await cliOutput()).not.toMatch(/Failed to update prerender files for/)
      })
    }

    if (isNextStart) {
      test('should of formatted build output correctly', async () => {
        expect(await cliOutput()).toMatch(/○ \/normal/)
        expect(await cliOutput()).toMatch(/[├└] {3}\/blog\/\[post\]/)
        expect(await cliOutput()).toMatch(/\+2 more paths/)
      })

      test('should output traces', async () => {
        const checks = [
          {
            page: '/_app',
            tests: [
              /(webpack-runtime\.js|\[turbopack\]_runtime\.js)/,
              /node_modules\/react\/index\.js/,
              /node_modules\/react\/package\.json/,
              isReact18
                ? /node_modules\/react\/cjs\/react\.production\.min\.js/
                : /node_modules\/react\/cjs\/react\.production\.js/,
            ],
            notTests: [],
          },
          {
            page: '/another',
            tests: [
              /(webpack-runtime\.js|\[turbopack\]_runtime\.js)/,
              /chunks\/.*?\.js/,
              /node_modules\/react\/index\.js/,
              /node_modules\/react\/package\.json/,
              isReact18
                ? /node_modules\/react\/cjs\/react\.production\.min\.js/
                : /node_modules\/react\/cjs\/react\.production\.js/,
              /\/world.txt/,
            ],
            notTests: [/node_modules\/@firebase\/firestore\/.*?\.js/, /\/server\.js/],
          },
          {
            page: '/blog/[post]',
            tests: [
              /(webpack-runtime\.js|\[turbopack\]_runtime\.js)/,
              /chunks\/.*?\.js/,
              /node_modules\/react\/index\.js/,
              /node_modules\/react\/package\.json/,
              isReact18
                ? /node_modules\/react\/cjs\/react\.production\.min\.js/
                : /node_modules\/react\/cjs\/react\.production\.js/,
              /node_modules\/@firebase\/firestore\/.*?\.js/,
            ],
            notTests: [/\/world.txt/],
          },
        ]

        for (const check of checks) {
          const contents = await next.call<string>(
            'readFile',
            join('.next/server/pages/', check.page + '.js.nft.json')
          )
          const { version, files } = JSON.parse(contents)
          expect(version).toBe(1)

          for (const item of check.tests) {
            expect(
              files.some((file: string) => item.test(file)),
              `${item} on ${check.page}, files:\n${files.join('\n')}`
            ).toBe(true)
          }

          if (sep === '/') {
            expect(
              check.notTests.some((item) => files.some((file: string) => item.test(file)))
            ).toBe(false)
          }
        }
      })
    }

    // This test is disabled in deployed environments because the initial on-demand revalidate call
    // is not actually producing a new response, until it's called for a second time
    // Rather than retrying just to fix the test, we need to investigate what might
    // be causing this behavior in a deployed environment.
    if (!isDev && !isDeploy) {
      test('should handle on-demand revalidate for fallback: blocking', async () => {
        const res = await request('/blocking-fallback/test-manual-1')

        const html = await res.text()
        const $ = cheerio.load(html)
        const initialTime = $('#time').text()

        expect(getCacheHeader(res)).toMatch(/MISS/)
        expect($('p').text()).toMatch(/Post:.*?test-manual-1/)

        // we use retry here as the cache might still be
        // writing to disk even after the above request has finished
        await retry(async () => {
          const res2 = await request('/blocking-fallback/test-manual-1')
          const html2 = await res2.text()
          const $2 = cheerio.load(html2)

          expect(getCacheHeader(res2)).toMatch(/(HIT|STALE)/)
          expect(initialTime).toBe($2('#time').text())
        })

        const res3 = await manualRevalidate(
          { pathname: '/blocking-fallback/test-manual-1' },
          { redirect: 'manual' }
        )

        expect(res3.status).toBe(200)
        const revalidateData = await res3.json()
        expect(revalidateData.revalidated).toBe(true)

        await retry(async () => {
          const res4 = await request('/blocking-fallback/test-manual-1')
          const html4 = await res4.text()
          const $4 = cheerio.load(html4)

          expect($4('#time').text()).not.toBe(initialTime)
          expect(getCacheHeader(res4)).toMatch(/(HIT|STALE)/)
        })
      })
    }

    if (!isDev && !isDeploy) {
      test('should automatically reset cache TTL when an error occurs and build cache was available', async () => {
        await patchFile('error.txt', 'yes', async () => {
          await waitFor(2000)

          for (let i = 0; i < 5; i++) {
            const res = await request('/blocking-fallback/test-errors-1')
            expect(res.status).toBe(200)
          }

          return retry(async () => {
            expect(await cliOutput()).toMatch(
              /throwing error for \/blocking-fallback\/test-errors-1/
            )
          })
        })
      })

      test('should automatically reset cache TTL when an error occurs and runtime cache was available', async () => {
        const res = await request('/blocking-fallback/test-errors-2')

        expect(res.status).toBe(200)
        await waitFor(2000)

        await patchFile('error.txt', 'yes', async () => {
          for (let i = 0; i < 5; i++) {
            const res = await request('/blocking-fallback/test-errors-2')
            expect(res.status).toBe(200)
          }

          return retry(async () => {
            expect(await cliOutput()).toMatch(
              /throwing error for \/blocking-fallback\/test-errors-2/
            )
          })
        })
      })

      test('should not on-demand revalidate for fallback: blocking with onlyGenerated if not generated', async () => {
        const res = await manualRevalidate(
          { pathname: '/blocking-fallback/test-if-generated-1', onlyGenerated: '1' },
          { redirect: 'manual' }
        )

        expect(res.status).toBe(200)
        const revalidateData = await res.json()
        expect(revalidateData.revalidated).toBe(true)

        expect(await cliOutput()).not.toContain(`getStaticProps test-if-generated-1`)

        const res2 = await request('/blocking-fallback/test-if-generated-1')
        expect(res2.headers.get('x-nextjs-cache')).toMatch(/(MISS)/)
        expect(await cliOutput()).toContain(`getStaticProps test-if-generated-1`)
      })

      test('should on-demand revalidate for fallback: blocking with onlyGenerated if generated', async () => {
        const beforeRevalidate = Date.now()
        const res = await request('/blocking-fallback/test-if-generated-2')
        await waitForCacheWrite('/blocking-fallback/test-if-generated-2', beforeRevalidate)
        const html = await res.text()
        const $ = cheerio.load(html)
        const initialTime = $('#time').text()
        expect($('p').text()).toMatch(/Post:.*?test-if-generated-2/)
        expect(res.headers.get('x-nextjs-cache')).toMatch(/MISS/)

        await retry(async () => {
          const res2 = await request('/blocking-fallback/test-if-generated-2')
          const html2 = await res2.text()
          const $2 = cheerio.load(html2)

          expect(initialTime).toBe($2('#time').text())
          expect(res2.headers.get('x-nextjs-cache')).toMatch(/(HIT|STALE)/)
        })

        const res3 = await manualRevalidate(
          { pathname: '/blocking-fallback/test-if-generated-2', onlyGenerated: '1' },
          { redirect: 'manual' }
        )

        expect(res3.status).toBe(200)
        const revalidateData = await res3.json()
        expect(revalidateData.revalidated).toBe(true)

        await retry(async () => {
          const res4 = await request('/blocking-fallback/test-if-generated-2')
          const html4 = await res4.text()
          const $4 = cheerio.load(html4)
          expect($4('#time').text()).not.toBe(initialTime)
          expect(res4.headers.get('x-nextjs-cache')).toMatch(/(HIT|STALE)/)
        })
      })

      test('should on-demand revalidate for revalidate: false', async () => {
        const html = await render('/blocking-fallback-once/test-manual-1')
        const $ = cheerio.load(html)
        const initialTime = $('#time').text()

        expect($('p').text()).toMatch(/Post:.*?test-manual-1/)

        const html2 = await render('/blocking-fallback-once/test-manual-1')
        const $2 = cheerio.load(html2)

        expect(initialTime).toBe($2('#time').text())

        const res = await manualRevalidate(
          { pathname: '/blocking-fallback-once/test-manual-1' },
          { redirect: 'manual' }
        )

        expect(res.status).toBe(200)
        const revalidateData = await res.json()
        expect(revalidateData.revalidated).toBe(true)

        const html4 = await render('/blocking-fallback-once/test-manual-1')
        const $4 = cheerio.load(html4)
        expect($4('#time').text()).not.toBe(initialTime)
      })

      test('should on-demand revalidate that returns notFound: true', async () => {
        const res = await request('/blocking-fallback-once/404-on-manual-revalidate')
        const html = await res.text()
        const $ = cheerio.load(html)
        const initialTime = $('#time').text()
        expect(res.headers.get('x-nextjs-cache')).toBe('HIT')

        expect($('p').text()).toMatch(/Post:.*?404-on-manual-revalidate/)

        const html2 = await render('/blocking-fallback-once/404-on-manual-revalidate')
        const $2 = cheerio.load(html2)

        expect(initialTime).toBe($2('#time').text())

        const res2 = await manualRevalidate(
          { pathname: '/blocking-fallback-once/404-on-manual-revalidate' },
          { redirect: 'manual' }
        )
        expect(res2.status).toBe(200)
        const revalidateData = await res2.json()
        expect(revalidateData.revalidated).toBe(true)

        const res3 = await request('/blocking-fallback-once/404-on-manual-revalidate')
        expect(res3.status).toBe(404)
        expect(await res3.text()).toContain('This page could not be found')
        expect(res3.headers.get('x-nextjs-cache')).toBe('HIT')
      })

      test('should handle on-demand revalidate for fallback: false', async () => {
        const res = await request('/catchall-explicit/test-manual-1')
        expect(res.status).toBe(404)

        // fallback: false pages should only manually revalidate
        // prerendered paths
        const res2 = await manualRevalidate(
          { pathname: '/catchall-explicity/test-manual-1' },
          { redirect: 'manual' }
        )

        expect(res2.status).toBe(200)
        const revalidateData = await res2.json()
        expect(revalidateData.revalidated).toBe(false)

        const res3 = await request('/catchall-explicit/test-manual-1')
        expect(res3.status).toBe(404)

        const res4 = await request('/catchall-explicit/first')
        expect(res4.status).toBe(200)
        const html = await res4.text()
        const $ = cheerio.load(html)
        const initialTime = $('#time').text()

        const res5 = await manualRevalidate(
          { pathname: '/catchall-explicit/first' },
          { redirect: 'manual' }
        )
        expect(res5.status).toBe(200)
        expect((await res5.json()).revalidated).toBe(true)

        const res6 = await request('/catchall-explicit/first')
        expect(res6.status).toBe(200)
        const html2 = await res6.text()
        const $2 = cheerio.load(html2)

        expect(initialTime).not.toBe($2('#time').text())
      })
    }

    test('should respond for catch-all deep folder', async () => {
      const res = await request(`/_next/data/${buildId}/catchall/first/second/third.json`)
      expect(res.status).toBe(200)
      expect(await res.text()).toContain('["first","second","third"]')
    })

    // this should come very last
    test('should not fail to update incremental cache', async () => {
      await waitFor(1000)
      expect(await cliOutput()).not.toContain('Failed to update prerender cache')
    })

    test('should not have experimental undici warning', async () => {
      expect(await cliOutput()).not.toContain('option is unnecessary in Node.js')
    })

    test('should not have attempted sending invalid payload', async () => {
      expect(await cliOutput()).not.toContain('argument entity must be string')
    })
  }
  runTests(isNextDev, isNextDeploy)
})
