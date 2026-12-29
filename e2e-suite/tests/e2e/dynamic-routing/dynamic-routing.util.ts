import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { isNextDev, type NextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectInlineSnapshot, loadRepoHelper, overlay } from '../../../support/overlay.ts'
import { element } from '../app-dir/element.util.ts'
import { readAttribute, readText, render$, retry } from '../element-reads.util.ts'

const { normalizeRegEx, normalizeManifest } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

/** `next.render()`. */
const render = async (next: NextApp, pathname: string) => (await fetch(next.url + pathname)).text()

type TestContext = {
  next: NextApp
  middlewareEnabled: boolean
}

export function runTests(ctx: TestContext, group?: 'navigation' | 'catch-all-and-assets') {
  if (group !== 'catch-all-and-assets') {
    runNavigationTests(ctx)
  }
  if (group !== 'navigation') {
    runCatchAllAndAssetsTests(ctx)
  }
}

function runNavigationTests(ctx: TestContext) {
  const { next, middlewareEnabled } = ctx

  if (isNextStart) {
    test('should have correct cache entries on prefetch', async ({ browser }) => {
      await openPage(browser, next, '/')
      await expect
        .poll(() => browser.evaluate('!!window.next.router.isReady'), { timeout: 60_000 })
        .toBe(true)

      const getCacheKeys = async () => {
        return (await browser.evaluate<string[]>('Object.keys(window.next.router.sdc)'))
          .map((key: string) => {
            return key
              .substring(key.indexOf('/_next'))
              .replace(/\/_next\/data\/(.*?)\//, '/_next/data/BUILD_ID/')
          })
          .sort()
      }

      const expectedCacheKeys = middlewareEnabled
        ? [
            '/_next/data/BUILD_ID/[name].json?another=value&name=%5Bname%5D',
            '/_next/data/BUILD_ID/added-later/first.json?name=added-later&comment=first',
            '/_next/data/BUILD_ID/blog/321/comment/123.json?name=321&id=123',
            '/_next/data/BUILD_ID/d/dynamic-1.json?id=dynamic-1',
            '/_next/data/BUILD_ID/on-mount/test-w-hash.json?post=test-w-hash',
            '/_next/data/BUILD_ID/p1/p2/all-ssg/hello.json?rest=hello',
            '/_next/data/BUILD_ID/p1/p2/all-ssg/hello1/hello2.json?rest=hello1&rest=hello2',
            '/_next/data/BUILD_ID/p1/p2/all-ssr/:42.json?rest=%3A42',
            '/_next/data/BUILD_ID/p1/p2/all-ssr/hello.json?rest=hello',
            '/_next/data/BUILD_ID/p1/p2/all-ssr/hello1%2F/he%2Fllo2.json?rest=hello1%2F&rest=he%2Fllo2',
            '/_next/data/BUILD_ID/p1/p2/all-ssr/hello1/hello2.json?rest=hello1&rest=hello2',
            '/_next/data/BUILD_ID/p1/p2/nested-all-ssg/hello.json?rest=hello',
            '/_next/data/BUILD_ID/p1/p2/nested-all-ssg/hello1/hello2.json?rest=hello1&rest=hello2',
            '/_next/data/BUILD_ID/post-1.json?fromHome=true&name=post-1',
            '/_next/data/BUILD_ID/post-1.json?hidden=value&name=post-1',
            '/_next/data/BUILD_ID/post-1.json?name=post-1',
            '/_next/data/BUILD_ID/post-1.json?name=post-1&another=value',
            '/_next/data/BUILD_ID/post-1/comment-1.json?name=post-1&comment=comment-1',
            '/_next/data/BUILD_ID/post-1/comments.json?name=post-1',
          ]
        : [
            '/_next/data/BUILD_ID/p1/p2/all-ssg/hello.json?rest=hello',
            '/_next/data/BUILD_ID/p1/p2/all-ssg/hello1/hello2.json?rest=hello1&rest=hello2',
            '/_next/data/BUILD_ID/p1/p2/nested-all-ssg/hello.json?rest=hello',
            '/_next/data/BUILD_ID/p1/p2/nested-all-ssg/hello1/hello2.json?rest=hello1&rest=hello2',
          ]

      // Prefetches land asynchronously after hydration. In webpack production
      // builds assets load differently than Turbopack so retry until the
      // expected set is present.
      await retry(async () => {
        expect(await getCacheKeys()).toEqual(expectedCacheKeys)
      })

      const cacheKeys = expectedCacheKeys

      const links = [
        {
          linkSelector: '#ssg-catch-all-single',
          waitForSelector: '#all-ssg-content',
        },
        {
          linkSelector: '#ssg-catch-all-single-interpolated',
          waitForSelector: '#all-ssg-content',
        },
        {
          linkSelector: '#ssg-catch-all-multi',
          waitForSelector: '#all-ssg-content',
        },
        {
          linkSelector: '#ssg-catch-all-multi-no-as',
          waitForSelector: '#all-ssg-content',
        },
        {
          linkSelector: '#ssg-catch-all-multi',
          waitForSelector: '#all-ssg-content',
        },
        {
          linkSelector: '#nested-ssg-catch-all-single',
          waitForSelector: '#nested-all-ssg-content',
        },
        {
          linkSelector: '#nested-ssg-catch-all-multi',
          waitForSelector: '#nested-all-ssg-content',
        },
      ]

      for (const { linkSelector, waitForSelector } of links) {
        await (await element(browser, linkSelector)).click()
        await element(browser, waitForSelector, 10_000)
        await browser.back()
        await element(browser, linkSelector, 10_000)
      }
      const newCacheKeys = await getCacheKeys()
      expect(newCacheKeys).toEqual(
        [...(middlewareEnabled ? ['/_next/data/BUILD_ID/index.json'] : []), ...cacheKeys].sort()
      )
    })
  }

  if (isNextDev) {
    test.skip('should not have error after pinging WebSocket', async ({ browser }) => {
      const websocketFrames: Array<{ payload: string | Buffer }> = []
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          page.on('websocket', (ws) => {
            ws.on('framereceived', ({ payload }) => websocketFrames.push({ payload }))
          })
        },
      })
      await browser.evaluate(`(function() {
        window.uncaughtErrs = []
        window.addEventListener('uncaughtexception', function (err) {
          window.uncaught.push(err)
        })
      })()`)
      const curFrames = [...websocketFrames]
      await retry(async () => {
        const newFrames = websocketFrames.slice(curFrames.length)

        const found = newFrames.some((frame) => {
          try {
            const data = JSON.parse('' + frame.payload)
            return data.event === 'pong'
          } catch (_) {}
          return false
        })
        expect(found).toBe(true)
      })
      expect(await browser.evaluate('window.uncaughtErrs.length')).toBe(0)
    })
  }

  test('should support long URLs for dynamic routes', async () => {
    const res = await fetch(
      next.url +
        '/dash/a9btBxtHQALZ6cxfuj18X6OLGNSkJVzrOXz41HG4QwciZfn7ggRZzPx21dWqGiTBAqFRiWvVNm5ko2lpyso5jtVaXg88dC1jKfqI2qmIcdeyJat8xamrIh2LWnrYRrsBcoKfQU65KHod8DPANuzPS3fkVYWlmov05GQbc82HwR1exOvPVKUKb5gBRWiN0WOh7hN4QyezIuq3dJINAptFQ6m2bNGjYACBRk4MOSHdcQG58oq5Ch7luuqrl9EcbWSa'
    )

    const html = await res.text()
    expect(res.status).toBe(200)
    expect(html).toContain('hi')
    expect(html).toContain('/dash/[hello-world]')
  })

  test('should handle only query on dynamic route', async ({ browser }) => {
    await openPage(browser, next, '/post-1')

    for (const expectedValues of [
      {
        id: 'dynamic-route-only-query',
        pathname: '/post-2',
        query: {},
        hash: '',
        navQuery: { name: 'post-2' },
      },
      {
        id: 'dynamic-route-only-query-extra',
        pathname: '/post-3',
        query: { another: 'value' },
        hash: '',
        navQuery: { name: 'post-3', another: 'value' },
      },
      {
        id: 'dynamic-route-only-query-obj',
        pathname: '/post-4',
        query: {},
        hash: '',
        navQuery: { name: 'post-4' },
      },
      {
        id: 'dynamic-route-only-query-obj-extra',
        pathname: '/post-5',
        query: { another: 'value' },
        hash: '',
        navQuery: { name: 'post-5', another: 'value' },
      },
      {
        id: 'dynamic-route-query-hash',
        pathname: '/post-2',
        query: {},
        hash: '#hash-too',
        navQuery: { name: 'post-2' },
      },
      {
        id: 'dynamic-route-query-extra-hash',
        pathname: '/post-3',
        query: { another: 'value' },
        hash: '#hash-again',
        navQuery: { name: 'post-3', another: 'value' },
      },
      {
        id: 'dynamic-route-query-hash-obj',
        pathname: '/post-4',
        query: {},
        hash: '#hash-too',
        navQuery: { name: 'post-4' },
      },
      {
        id: 'dynamic-route-query-obj-extra-hash',
        pathname: '/post-5',
        query: { another: 'value' },
        hash: '#hash-again',
        navQuery: { name: 'post-5', another: 'value' },
      },
    ]) {
      const { id, pathname, query, hash, navQuery } = expectedValues

      const parsedHref = new URL(
        (await readAttribute(browser, `#${id}`, 'href'))!,
        await browser.url()
      )
      expect(parsedHref.pathname).toBe(pathname)
      expect(Object.fromEntries(parsedHref.searchParams.entries())).toEqual(query)
      expect(parsedHref.hash || '').toBe(hash)

      await browser.evaluate('window.beforeNav = 1')
      await (await element(browser, `#${id}`)).click()

      await retry(async () => {
        expect(JSON.parse(await readText(browser, '#query'))).toEqual(navQuery)
      })
      expect(await browser.evaluate('window.location.pathname')).toBe(pathname)
      expect(await browser.evaluate('window.location.hash')).toBe(hash)
      expect(
        Object.fromEntries(
          new URLSearchParams(await browser.evaluate<string>('window.location.search'))
        )
      ).toEqual(query)
      expect(await browser.evaluate('window.beforeNav')).toBe(1)
    }
  })

  test('should handle only hash on dynamic route', async ({ browser }) => {
    await openPage(browser, next, '/post-1')
    const parsedHref = new URL(
      (await readAttribute(browser, '#dynamic-route-only-hash', 'href'))!,
      await browser.url()
    )
    expect(parsedHref.pathname).toBe('/post-1')
    expect(parsedHref.hash).toBe('#only-hash')
    expect(Object.fromEntries(parsedHref.searchParams.entries())).toEqual({})

    const parsedHref2 = new URL(
      (await readAttribute(browser, '#dynamic-route-only-hash-obj', 'href'))!,
      await browser.url()
    )
    expect(parsedHref2.pathname).toBe('/post-1')
    expect(parsedHref2.hash).toBe('#only-hash-obj')
    expect(Object.fromEntries(parsedHref2.searchParams.entries())).toEqual({})

    expect(await browser.evaluate('window.location.hash')).toBe('')

    await (await element(browser, '#dynamic-route-only-hash')).click()
    expect(await browser.evaluate('window.location.hash')).toBe('#only-hash')

    await (await element(browser, '#dynamic-route-only-hash-obj')).click()
    expect(await browser.evaluate('window.location.hash')).toBe('#only-hash-obj')
  })

  test('should navigate with hash to dynamic route with link', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeNav = 1')

    await (await element(browser, '#view-post-1-hash-1')).click()
    await element(browser, '#asdf', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)
    expect(JSON.parse(await readText(browser, '#query'))).toEqual({
      name: 'post-1',
    })
    expect(await browser.evaluate('window.next.router.pathname')).toBe('/[name]')
    expect(await browser.evaluate('window.location.pathname')).toBe('/post-1')
    expect(await browser.evaluate('window.location.hash')).toBe('#my-hash')
    expect(await browser.evaluate<string>('window.location.search')).toBe('')

    await browser.back()
    await element(browser, '#view-post-1-hash-1-interpolated', 10_000)
    await (await element(browser, '#view-post-1-hash-1-interpolated')).click()
    await element(browser, '#asdf', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)
    expect(JSON.parse(await readText(browser, '#query'))).toEqual({
      name: 'post-1',
    })
    expect(await browser.evaluate('window.next.router.pathname')).toBe('/[name]')
    expect(await browser.evaluate('window.location.pathname')).toBe('/post-1')
    expect(await browser.evaluate('window.location.hash')).toBe('#my-hash')
    expect(await browser.evaluate<string>('window.location.search')).toBe('')

    await browser.back()
    await element(browser, '#view-post-1-hash-1-href-only', 10_000)
    await (await element(browser, '#view-post-1-hash-1-href-only')).click()
    await element(browser, '#asdf', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)
    expect(JSON.parse(await readText(browser, '#query'))).toEqual({
      name: 'post-1',
    })
    expect(await browser.evaluate('window.next.router.pathname')).toBe('/[name]')
    expect(await browser.evaluate('window.location.pathname')).toBe('/post-1')
    expect(await browser.evaluate('window.location.hash')).toBe('#my-hash')
    expect(await browser.evaluate<string>('window.location.search')).toBe('')
  })

  test('should navigate with hash to dynamic route with router', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate(`(function() {
      window.beforeNav = 1
      window.next.router.push('/[name]', '/post-1#my-hash')
    })()`)

    await element(browser, '#asdf', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)
    expect(JSON.parse(await readText(browser, '#query'))).toEqual({
      name: 'post-1',
    })
    expect(await browser.evaluate('window.next.router.pathname')).toBe('/[name]')
    expect(await browser.evaluate('window.location.pathname')).toBe('/post-1')
    expect(await browser.evaluate('window.location.hash')).toBe('#my-hash')
    expect(await browser.evaluate<string>('window.location.search')).toBe('')

    await browser.back()
    await element(browser, '#view-post-1-hash-1-interpolated', 10_000)

    await browser.evaluate(`(function() {
      window.beforeNav = 1
      window.next.router.push({
        hash: 'my-hash',
        pathname: '/[name]',
        query: {
          name: 'post-1'
        }
      })
    })()`)

    await element(browser, '#asdf', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)
    expect(JSON.parse(await readText(browser, '#query'))).toEqual({
      name: 'post-1',
    })
    expect(await browser.evaluate('window.next.router.pathname')).toBe('/[name]')
    expect(await browser.evaluate('window.location.pathname')).toBe('/post-1')
    expect(await browser.evaluate('window.location.hash')).toBe('#my-hash')
    expect(await browser.evaluate<string>('window.location.search')).toBe('')

    await browser.evaluate(`(function() {
      window.beforeNav = 1
      window.next.router.push('/post-1#my-hash')
    })()`)

    await element(browser, '#asdf', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)
    expect(JSON.parse(await readText(browser, '#query'))).toEqual({
      name: 'post-1',
    })
    expect(await browser.evaluate('window.next.router.pathname')).toBe('/[name]')
    expect(await browser.evaluate('window.location.pathname')).toBe('/post-1')
    expect(await browser.evaluate('window.location.hash')).toBe('#my-hash')
    expect(await browser.evaluate<string>('window.location.search')).toBe('')
  })

  test('should not have any query values when not defined', async () => {
    const $ = await render$(next, '/')
    expect(JSON.parse($('#query').text())).toEqual([])
  })

  test('should render normal route', async () => {
    const html = await render(next, '/')
    expect(html).toMatch(/my blog/i)
  })

  test('should render another normal route', async () => {
    const html = await render(next, '/another')
    expect(html).toMatch(/hello from another/)
  })

  test('should render dynamic page', async () => {
    const html = await render(next, '/post-1')
    expect(html).toMatch(/this is.*?post-1/i)
  })

  test('should prioritize a non-dynamic page', async () => {
    const html = await render(next, '/post-1/comments')
    expect(html).toMatch(/show comments for.*post-1.*here/i)
  })

  test('should render nested dynamic page', async () => {
    const html = await render(next, '/post-1/comment-1')
    expect(html).toMatch(/i am.*comment-1.*on.*post-1/i)
  })

  test('should render optional dynamic page', async () => {
    const html = await render(next, '/blog/543/comment')
    expect(html).toMatch(/404/i)
  })

  test('should render nested optional dynamic page', async () => {
    const html = await render(next, '/blog/321/comment/123')
    expect(html).toMatch(/blog post.*321.*comment.*123/i)
  })

  test('should not error when requesting dynamic page with /api', async () => {
    const res = await fetch(next.url + '/api')
    expect(res.status).toBe(200)
    expect(await res.text()).toMatch(/this is.*?api/i)
  })

  test('should render dynamic route with query', async ({ browser }) => {
    await openPage(browser, next, '/')
    await (await element(browser, '#view-post-1-with-query')).click()
    await retry(async () => {
      const url = await browser.evaluate<string>('window.location.search')
      expect(url).toBe('?fromHome=true')
    })
  })

  if (isNextDev) {
    test('should not have any console warnings on initial load', async ({ browser }) => {
      await openPage(browser, next, '/')
      expect(await browser.evaluate('window.caughtWarns')).toEqual([])
    })

    test('should not have any console warnings when navigating to dynamic route', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await browser.evaluate('window.beforeNav = 1')
      await (await element(browser, '#dynamic-route-no-as')).click()
      await element(browser, '#asdf', 10_000)

      expect(await browser.evaluate('window.beforeNav')).toBe(1)

      const text = await readText(browser, '#asdf')
      expect(text).toMatch(/this is.*?dynamic-1/i)
      expect(await browser.evaluate('window.caughtWarns')).toEqual([])
    })
  }

  test('should navigate to a dynamic page successfully', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeNav = 1')
    await (await element(browser, '#view-post-1')).click()
    await element(browser, '#asdf', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    const text = await readText(browser, '#asdf')
    expect(text).toMatch(/this is.*?post-1/i)
  })

  test('should navigate to a dynamic page with href with differing query and as correctly', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeNav = 1')
    await (await element(browser, '#view-post-1-hidden-query')).click()
    await element(browser, '#asdf', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    const text = await readText(browser, '#asdf')
    expect(text).toMatch(/this is.*?post-1/i)
  })

  test('should navigate to a dynamic page successfully no as', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeNav = 1')
    await (await element(browser, '#view-post-1-no-as')).click()
    await element(browser, '#asdf', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    const text = await readText(browser, '#asdf')
    expect(text).toMatch(/this is.*?post-1/i)
  })

  test('should navigate to a dynamic page successfully interpolated', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeNav = 1')

    const href = (await readAttribute(browser, '#view-post-1-interpolated', 'href'))!

    const parsedHref = new URL(href, await browser.url())
    expect(parsedHref.pathname).toBe('/post-1')
    expect(Object.fromEntries(parsedHref.searchParams.entries())).toEqual({})

    await (await element(browser, '#view-post-1-interpolated')).click()
    await element(browser, '#asdf', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    const text = await readText(browser, '#asdf')
    expect(text).toMatch(/this is.*?post-1/i)
  })

  test('should navigate to a dynamic page successfully interpolated with additional query values', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeNav = 1')

    const href = (await readAttribute(browser, '#view-post-1-interpolated-more-query', 'href'))!

    const parsedHref = new URL(href, await browser.url())
    expect(parsedHref.pathname).toBe('/post-1')
    expect(Object.fromEntries(parsedHref.searchParams.entries())).toEqual({
      another: 'value',
    })
    await (await element(browser, '#view-post-1-interpolated-more-query')).click()
    await element(browser, '#asdf', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    const text = await readText(browser, '#asdf')
    expect(text).toMatch(/this is.*?post-1/i)

    const query = JSON.parse(await readText(browser, '#query'))
    expect(query).toEqual({
      name: 'post-1',
      another: 'value',
    })
  })

  test('should allow calling Router.push on mount successfully', async ({ browser }) => {
    await openPage(browser, next, '/post-1/on-mount-redir')
    await element(browser, 'h3', 10_000)
    expect(await readText(browser, 'h3')).toBe('My blog')
  })

  test('should navigate optional dynamic page', async ({ browser }) => {
    await openPage(browser, next, '/')
    await (await element(browser, '#view-post-1-comments')).click()
    await element(browser, '#asdf', 10_000)

    const text = await readText(browser, '#asdf')
    expect(text).toMatch(/comments for post-1 here/i)
  })

  test('should navigate optional dynamic page with value', async ({ browser }) => {
    await openPage(browser, next, '/')
    await (await element(browser, '#view-nested-dynamic-cmnt')).click()
    await element(browser, '#asdf', 10_000)

    const text = await readText(browser, '#asdf')
    expect(text).toMatch(/blog post.*321.*comment.*123/i)
  })

  test('should navigate to a nested dynamic page successfully', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeNav = 1')
    await (await element(browser, '#view-post-1-comment-1')).click()
    await element(browser, '#asdf', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    const text = await readText(browser, '#asdf')
    expect(text).toMatch(/i am.*comment-1.*on.*post-1/i)
  })

  test('should navigate to a nested dynamic page successfully no as', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeNav = 1')
    await (await element(browser, '#view-post-1-comment-1-no-as')).click()
    await element(browser, '#asdf', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    const text = await readText(browser, '#asdf')
    expect(text).toMatch(/i am.*comment-1.*on.*post-1/i)
  })

  test('should navigate to a nested dynamic page successfully interpolated', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeNav = 1')

    const href = (await readAttribute(browser, '#view-post-1-comment-1-interpolated', 'href'))!

    expect(new URL(href, await browser.url()).pathname).toBe('/post-1/comment-1')

    await (await element(browser, '#view-post-1-comment-1-interpolated')).click()
    await element(browser, '#asdf', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    const text = await readText(browser, '#asdf')
    expect(text).toMatch(/i am.*comment-1.*on.*post-1/i)
  })
}

function runCatchAllAndAssetsTests(ctx: TestContext) {
  const { next, middlewareEnabled } = ctx

  test('should pass params in getInitialProps during SSR', async () => {
    const html = await render(next, '/post-1/cmnt-1')
    expect(html).toMatch(/gip.*post-1/i)
  })

  test('should pass params in getInitialProps during client navigation', async ({ browser }) => {
    await openPage(browser, next, '/')

    await (await element(browser, '#view-post-1-comment-1')).click()
    const text = await readText(browser, '[data-testid="gip-query"]')

    expect(text).toMatch(/gip.*post-1/i)
  })

  test('[catch all] should not match root on SSR', async () => {
    const res = await fetch(next.url + '/p1/p2/all-ssr')
    expect(res.status).toBe(404)
  })

  test('[catch all] should pass param in getInitialProps during SSR', async () => {
    const $ = await render$(next, '/p1/p2/all-ssr/test1')
    expect($('#all-ssr-content').text()).toBe('{"rest":["test1"]}')
  })

  test('[catch all] should pass params in getInitialProps during SSR', async () => {
    const $ = await render$(next, '/p1/p2/all-ssr/test1/test2')
    expect($('#all-ssr-content').text()).toBe('{"rest":["test1","test2"]}')
  })

  test('[catch all] should strip trailing slash', async () => {
    const $ = await render$(next, '/p1/p2/all-ssr/test1/test2/')
    expect($('#all-ssr-content').text()).toBe('{"rest":["test1","test2"]}')
  })

  test('[catch all] should not decode slashes (start)', async () => {
    const $ = await render$(next, '/p1/p2/all-ssr/test1/%2Ftest2')
    expect($('#all-ssr-content').text()).toBe('{"rest":["test1","/test2"]}')
  })

  test('[catch all] should not decode slashes (end)', async () => {
    const $ = await render$(next, '/p1/p2/all-ssr/test1%2F/test2')
    expect($('#all-ssr-content').text()).toBe('{"rest":["test1/","test2"]}')
  })

  test('[catch all] should not decode slashes (middle)', async () => {
    const $ = await render$(next, '/p1/p2/all-ssr/test1/te%2Fst2')
    expect($('#all-ssr-content').text()).toBe('{"rest":["test1","te/st2"]}')
  })

  test('[catch-all] should pass params in getInitialProps during client navigation (single)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await (await element(browser, '#catch-all-single')).click()
    await element(browser, '#all-ssr-content', 10_000)

    const text = await readText(browser, '#all-ssr-content')
    expect(text).toBe('{"rest":["hello"]}')
  })

  test('[catch-all] should pass params in getInitialProps during client navigation (multi)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await (await element(browser, '#catch-all-multi')).click()
    await element(browser, '#all-ssr-content', 10_000)

    const text = await readText(browser, '#all-ssr-content')
    expect(text).toBe('{"rest":["hello1","hello2"]}')
  })

  test('[catch-all] should pass params in getInitialProps during client navigation (encoded)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await (await element(browser, '#catch-all-enc')).click()
    await element(browser, '#all-ssr-content', 10_000)

    const text = await readText(browser, '#all-ssr-content')
    expect(text).toBe('{"rest":["hello1/","he/llo2"]}')
  })

  test("[catch-all] shouldn't fail on colon followed by double digits in the path", async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await (await element(browser, '#catch-all-colonnumber')).click()
    await element(browser, '#all-ssr-content', 10_000)

    const text = await readText(browser, '#all-ssr-content')
    expect(text).toBe('{"rest":[":42"]}')
  })

  if (isNextStart) {
    test('[ssg: catch all] should pass param in getStaticProps during SSR', async () => {
      const buildId = (await next.call<string>('readFile', '.next/BUILD_ID')).trim()
      const data = await render(next, `/_next/data/${buildId}/p1/p2/all-ssg/test1.json`)
      expect(JSON.parse(data).pageProps.params).toEqual({ rest: ['test1'] })
    })

    test('[ssg: catch all] should pass params in getStaticProps during SSR', async () => {
      const buildId = (await next.call<string>('readFile', '.next/BUILD_ID')).trim()
      const data = await render(next, `/_next/data/${buildId}/p1/p2/all-ssg/test1/test2.json`)
      expect(JSON.parse(data).pageProps.params).toEqual({
        rest: ['test1', 'test2'],
      })
    })

    test('[nested ssg: catch all] should pass param in getStaticProps during SSR', async () => {
      const buildId = (await next.call<string>('readFile', '.next/BUILD_ID')).trim()
      const data = await render(next, `/_next/data/${buildId}/p1/p2/nested-all-ssg/test1.json`)
      expect(JSON.parse(data).pageProps.params).toEqual({ rest: ['test1'] })
    })

    test('[nested ssg: catch all] should pass params in getStaticProps during SSR', async () => {
      const buildId = (await next.call<string>('readFile', '.next/BUILD_ID')).trim()
      const data = await render(
        next,
        `/_next/data/${buildId}/p1/p2/nested-all-ssg/test1/test2.json`
      )
      expect(JSON.parse(data).pageProps.params).toEqual({
        rest: ['test1', 'test2'],
      })
    })

    test('[predefined ssg: catch all] should pass param in getStaticProps during SSR', async () => {
      const buildId = (await next.call<string>('readFile', '.next/BUILD_ID')).trim()
      const data = await render(next, `/_next/data/${buildId}/p1/p2/predefined-ssg/test1.json`)
      expect(JSON.parse(data).pageProps.params).toEqual({ rest: ['test1'] })
    })

    test('[predefined ssg: catch all] should pass params in getStaticProps during SSR', async () => {
      const buildId = (await next.call<string>('readFile', '.next/BUILD_ID')).trim()
      const data = await render(
        next,
        `/_next/data/${buildId}/p1/p2/predefined-ssg/test1/test2.json`
      )
      expect(JSON.parse(data).pageProps.params).toEqual({
        rest: ['test1', 'test2'],
      })
    })

    test('[predefined ssg: prerendered catch all] should pass param in getStaticProps during SSR', async () => {
      const buildId = (await next.call<string>('readFile', '.next/BUILD_ID')).trim()
      const data = await render(next, `/_next/data/${buildId}/p1/p2/predefined-ssg/one-level.json`)
      expect(JSON.parse(data).pageProps.params).toEqual({
        rest: ['one-level'],
      })
    })

    test('[predefined ssg: prerendered catch all] should pass params in getStaticProps during SSR', async () => {
      const buildId = (await next.call<string>('readFile', '.next/BUILD_ID')).trim()
      const data = await render(
        next,
        `/_next/data/${buildId}/p1/p2/predefined-ssg/1st-level/2nd-level.json`
      )
      expect(JSON.parse(data).pageProps.params).toEqual({
        rest: ['1st-level', '2nd-level'],
      })
    })
  }

  test('[ssg: catch-all] should pass params in getStaticProps during client navigation (single)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeNav = 1')
    await (await element(browser, '#ssg-catch-all-single')).click()
    await element(browser, '#all-ssg-content', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    const text = await readText(browser, '#all-ssg-content')
    expect(text).toBe('{"rest":["hello"]}')
  })

  test('[ssg: catch-all] should pass params in getStaticProps during client navigation (single interpolated)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeNav = 1')

    const href = (await readAttribute(browser, '#ssg-catch-all-single-interpolated', 'href'))!

    expect(new URL(href, await browser.url()).pathname).toBe('/p1/p2/all-ssg/hello')

    await (await element(browser, '#ssg-catch-all-single-interpolated')).click()
    await element(browser, '#all-ssg-content', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    const text = await readText(browser, '#all-ssg-content')
    expect(text).toBe('{"rest":["hello"]}')
  })

  test('[ssg: catch-all] should pass params in getStaticProps during client navigation (multi)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeNav = 1')
    await (await element(browser, '#ssg-catch-all-multi')).click()
    await element(browser, '#all-ssg-content', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    const text = await readText(browser, '#all-ssg-content')
    expect(text).toBe('{"rest":["hello1","hello2"]}')
  })

  test('[ssg: catch-all] should pass params in getStaticProps during client navigation (multi) no as', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeNav = 1')
    await (await element(browser, '#ssg-catch-all-multi-no-as')).click()
    await element(browser, '#all-ssg-content', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    const text = await readText(browser, '#all-ssg-content')
    expect(text).toBe('{"rest":["hello1","hello2"]}')
  })

  test('[ssg: catch-all] should pass params in getStaticProps during client navigation (multi interpolated)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeNav = 1')

    const href = (await readAttribute(browser, '#ssg-catch-all-multi-interpolated', 'href'))!

    expect(new URL(href, await browser.url()).pathname).toBe('/p1/p2/all-ssg/hello1/hello2')

    await (await element(browser, '#ssg-catch-all-multi-interpolated')).click()
    await element(browser, '#all-ssg-content', 10_000)

    expect(await browser.evaluate('window.beforeNav')).toBe(1)

    const text = await readText(browser, '#all-ssg-content')
    expect(text).toBe('{"rest":["hello1","hello2"]}')
  })

  test('[nested ssg: catch-all] should pass params in getStaticProps during client navigation (single)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await (await element(browser, '#nested-ssg-catch-all-single')).click()
    await element(browser, '#nested-all-ssg-content', 10_000)

    const text = await readText(browser, '#nested-all-ssg-content')
    expect(text).toBe('{"rest":["hello"]}')
  })

  test('[nested ssg: catch-all] should pass params in getStaticProps during client navigation (multi)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await (await element(browser, '#nested-ssg-catch-all-multi')).click()
    await element(browser, '#nested-all-ssg-content', 10_000)

    const text = await readText(browser, '#nested-all-ssg-content')
    expect(text).toBe('{"rest":["hello1","hello2"]}')
  })

  test('should update dynamic values on mount', async ({ browser }) => {
    const html = await render(next, '/on-mount/post-1')
    expect(html).toMatch(/onmpost:.*pending/)

    await openPage(browser, next, '/on-mount/post-1')
    await retry(async () => {
      const innerHTML = await browser.evaluate<string>(`document.body.innerHTML`)
      expect(innerHTML).toMatch(/onmpost:.*post-1/)
    })
  })

  test('should not have placeholder query values for SSS', async () => {
    const html = await render(next, '/on-mount/post-1')
    expect(html).not.toMatch(/post:.*?\[post\].*?<\/p>/)
  })

  test('should update with a hash in the URL', async ({ browser }) => {
    await openPage(browser, next, '/on-mount/post-1#abc')
    await retry(async () => {
      const innerHTML = await browser.evaluate<string>(`document.body.innerHTML`)
      expect(innerHTML).toMatch(/onmpost:.*post-1/)
    })
  })

  test('should scroll to a hash on mount', async ({ browser }) => {
    await openPage(browser, next, '/on-mount/post-1#item-400')

    await retry(async () => {
      const innerHTML = await browser.evaluate<string>(`document.body.innerHTML`)
      expect(innerHTML).toMatch(/onmpost:.*post-1/)
    })

    const elementPosition = await browser.evaluate(
      `document.querySelector("#item-400").getBoundingClientRect().y`
    )
    expect(elementPosition).toEqual(0)
  })

  test('should scroll to a hash on client-side navigation', async ({ browser }) => {
    await openPage(browser, next, '/')
    await (await element(browser, '#view-dynamic-with-hash')).click()
    await element(browser, '#asdf', 10_000)

    const text = await readText(browser, '#asdf')
    expect(text).toMatch(/onmpost:.*test-w-hash/)

    const elementPosition = await browser.evaluate(
      `document.querySelector("#item-400").getBoundingClientRect().y`
    )
    expect(elementPosition).toEqual(0)
  })

  test('should prioritize public files over dynamic route', async () => {
    const data = await render(next, '/hello.txt')
    expect(data).toMatch(/hello world/)
  })

  test('should serve file with space from public folder', async () => {
    const res = await fetch(next.url + '/hello copy.txt')
    const text = (await res.text()).trim()
    expect(text).toBe('hello world copy')
    expect(res.status).toBe(200)
  })

  test('should serve file with plus from public folder', async () => {
    const res = await fetch(next.url + '/hello+copy.txt')
    const text = (await res.text()).trim()
    expect(text).toBe('hello world +')
    expect(res.status).toBe(200)
  })

  test('should serve file from public folder encoded', async () => {
    const res = await fetch(next.url + '/hello%20copy.txt')
    const text = (await res.text()).trim()
    expect(text).toBe('hello world copy')
    expect(res.status).toBe(200)
  })

  test('should serve file with %20 from public folder', async () => {
    const res = await fetch(next.url + '/hello%2520copy.txt')
    const text = (await res.text()).trim()
    expect(text).toBe('hello world %20')
    expect(res.status).toBe(200)
  })

  test('should serve file with space from static folder', async () => {
    const res = await fetch(next.url + '/static/hello copy.txt')
    const text = (await res.text()).trim()
    expect(text).toBe('hello world copy')
    expect(res.status).toBe(200)
  })

  test('should serve file with plus from static folder', async () => {
    const res = await fetch(next.url + '/static/hello+copy.txt')
    const text = (await res.text()).trim()
    expect(text).toBe('hello world +')
    expect(res.status).toBe(200)
  })

  test('should serve file from static folder encoded', async () => {
    const res = await fetch(next.url + '/static/hello%20copy.txt')
    const text = (await res.text()).trim()
    expect(text).toBe('hello world copy')
    expect(res.status).toBe(200)
  })

  test('should serve file with %20 from static folder', async () => {
    const res = await fetch(next.url + '/static/hello%2520copy.txt')
    const text = (await res.text()).trim()
    expect(text).toBe('hello world %20')
    expect(res.status).toBe(200)
  })

  test('should respond with bad request with invalid encoding', async () => {
    const res = await fetch(next.url + '/%')
    expect(res.status).toBe(400)
  })

  test('should not preload buildManifest for non-auto export dynamic pages', async () => {
    const $ = await render$(next, '/hello')
    let found = 0

    for (const el of Array.from($('link[rel="preload"]'))) {
      const { href } = (el as any).attribs
      if (href.includes('_buildManifest')) {
        found++
      }
    }

    expect(found).toBe(0)
  })

  if (isNextDev) {
    test('should resolve dynamic route href for page added later', async ({ browser }) => {
      await openPage(browser, next, '/')

      await next.patchFile(
        'pages/added-later/[slug].js',
        `
        import { useRouter } from 'next/router'

        export default function Page() {
          return <p id='added-later'>slug: {useRouter().query.slug}</p>
        }
      `
      )

      try {
        await retry(async () => {
          const res = await fetch(next.url + '/_next/static/development/_devPagesManifest.json')
          expect(res.ok).toBe(true)
          expect((await res.json()).pages).toContain('/added-later/[slug]')
          // HMR updates the client's route list asynchronously, after the
          // server can already serve the new manifest.
          expect(await browser.evaluate('window.__DEV_PAGES_MANIFEST?.pages')).toContain(
            '/added-later/[slug]'
          )
        })

        await (await element(browser, '#added-later-link')).click()
        await element(browser, '#added-later', 10_000)
        expect(await readText(browser, '#added-later')).toBe('slug: first')
      } finally {
        await next.call('deleteFile', 'pages/added-later/[slug].js')
      }
    })

    if (!middlewareEnabled) {
      test('should show error when interpolating fails for href', async ({ browser }) => {
        await openPage(browser, next, '/')
        await (await element(browser, '#view-post-1-interpolated-incorrectly')).click()
        await overlay(browser).waitForRedbox()
        const header = await overlay(browser).getRedboxHeader()
        expect(header).toContain(
          'The provided `href` (/[name]?another=value) value is missing query values (name) to be interpolated properly.'
        )
      })
    }

    test('should work with HMR correctly', async ({ browser }) => {
      await openPage(browser, next, '/post-1/comments')
      let text = await browser.evaluate<string>(`document.documentElement.innerHTML`)
      expect(text).toMatch(/comments for.*post-1/)

      const origContent = await next.call<string>('readFile', 'pages/[name]/comments.js')
      const newContent = origContent.replace(/comments/, 'commentss')

      try {
        await next.patchFile('pages/[name]/comments.js', newContent)

        await retry(async () => {
          const text = await browser.evaluate<string>(`document.documentElement.innerHTML`)
          expect(text).toMatch(/commentss for.*post-1/)
        })
      } finally {
        await next.patchFile('pages/[name]/comments.js', origContent)
      }
    })
  }

  if (isNextStart) {
    test('should output a routes-manifest correctly', async () => {
      const buildId = (await next.call<string>('readFile', '.next/BUILD_ID')).trim()
      const manifest = JSON.parse(await next.call<string>('readFile', '.next/routes-manifest.json'))

      for (const route of manifest.dynamicRoutes) {
        route.regex = normalizeRegEx(route.regex)

        new RegExp(route.regex)
        new RegExp(route.namedRegex)
      }

      for (const route of manifest.dataRoutes) {
        route.dataRouteRegex = normalizeRegEx(route.dataRouteRegex)

        new RegExp(route.dataRouteRegex)
        new RegExp(route.namedDataRouteRegex)
      }

      const normalizedManifest = normalizeManifest(manifest, [[buildId, 'BUILD_ID']])

      if (process.env.__NEXT_CACHE_COMPONENTS === 'true') {
        await expectInlineSnapshot(
          normalizedManifest,
          `
       {
         "appType": "pages",
         "basePath": "",
         "caseSensitive": false,
         "dataRoutes": [
           {
             "dataRouteRegex": "^\\/_next\\/data\\/BUILD_ID\\/b\\/([^\\/]+?)\\.json$",
             "namedDataRouteRegex": "^/_next/data/BUILD_ID/b/(?<nxtP123>[^/]+?)\\.json$",
             "page": "/b/[123]",
             "routeKeys": {
               "nxtP123": "nxtP123",
             },
           },
           {
             "dataRouteRegex": "^\\/_next\\/data\\/BUILD_ID\\/c\\/([^\\/]+?)\\.json$",
             "namedDataRouteRegex": "^/_next/data/BUILD_ID/c/(?<a>[^/]+?)\\.json$",
             "page": "/c/[alongparamnameshouldbeallowedeventhoughweird]",
             "routeKeys": {
               "a": "nxtPalongparamnameshouldbeallowedeventhoughweird",
             },
           },
           {
             "dataRouteRegex": "^\\/_next\\/data\\/BUILD_ID\\/p1\\/p2\\/all\\-ssg\\/(.+?)\\.json$",
             "namedDataRouteRegex": "^/_next/data/BUILD_ID/p1/p2/all\\-ssg/(?<nxtPrest>.+?)\\.json$",
             "page": "/p1/p2/all-ssg/[...rest]",
             "routeKeys": {
               "nxtPrest": "nxtPrest",
             },
           },
           {
             "dataRouteRegex": "^\\/_next\\/data\\/BUILD_ID\\/p1\\/p2\\/nested\\-all\\-ssg\\/(.+?)\\.json$",
             "namedDataRouteRegex": "^/_next/data/BUILD_ID/p1/p2/nested\\-all\\-ssg/(?<nxtPrest>.+?)\\.json$",
             "page": "/p1/p2/nested-all-ssg/[...rest]",
             "routeKeys": {
               "nxtPrest": "nxtPrest",
             },
           },
           {
             "dataRouteRegex": "^\\/_next\\/data\\/BUILD_ID\\/p1\\/p2\\/predefined\\-ssg\\/(.+?)\\.json$",
             "namedDataRouteRegex": "^/_next/data/BUILD_ID/p1/p2/predefined\\-ssg/(?<nxtPrest>.+?)\\.json$",
             "page": "/p1/p2/predefined-ssg/[...rest]",
             "routeKeys": {
               "nxtPrest": "nxtPrest",
             },
           },
           {
             "dataRouteRegex": "^\\/_next\\/data\\/BUILD_ID\\/([^\\/]+?)\\/([^\\/]+?)\\/(.+?)\\.json$",
             "namedDataRouteRegex": "^/_next/data/BUILD_ID/(?<nxtPname>[^/]+?)/(?<nxtPcomment>[^/]+?)/(?<nxtPrest>.+?)\\.json$",
             "page": "/[name]/[comment]/[...rest]",
             "routeKeys": {
               "nxtPcomment": "nxtPcomment",
               "nxtPname": "nxtPname",
               "nxtPrest": "nxtPrest",
             },
           },
         ],
         "dynamicRoutes": [
           {
             "namedRegex": "^/b/(?<nxtP123>[^/]+?)(?:/)?$",
             "page": "/b/[123]",
             "regex": "^\\/b\\/([^\\/]+?)(?:\\/)?$",
             "routeKeys": {
               "nxtP123": "nxtP123",
             },
           },
           {
             "namedRegex": "^/blog/(?<nxtPname>[^/]+?)/comment/(?<nxtPid>[^/]+?)(?:/)?$",
             "page": "/blog/[name]/comment/[id]",
             "regex": "^\\/blog\\/([^\\/]+?)\\/comment\\/([^\\/]+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPid": "nxtPid",
               "nxtPname": "nxtPname",
             },
           },
           {
             "namedRegex": "^/c/(?<a>[^/]+?)(?:/)?$",
             "page": "/c/[alongparamnameshouldbeallowedeventhoughweird]",
             "regex": "^\\/c\\/([^\\/]+?)(?:\\/)?$",
             "routeKeys": {
               "a": "nxtPalongparamnameshouldbeallowedeventhoughweird",
             },
           },
           {
             "namedRegex": "^/catchall\\-dash/(?<nxtPhelloworld>.+?)(?:/)?$",
             "page": "/catchall-dash/[...hello-world]",
             "regex": "^\\/catchall\\-dash\\/(.+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPhelloworld": "nxtPhello-world",
             },
           },
           {
             "namedRegex": "^/d/(?<nxtPid>[^/]+?)(?:/)?$",
             "page": "/d/[id]",
             "regex": "^\\/d\\/([^\\/]+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPid": "nxtPid",
             },
           },
           {
             "namedRegex": "^/dash/(?<nxtPhelloworld>[^/]+?)(?:/)?$",
             "page": "/dash/[hello-world]",
             "regex": "^\\/dash\\/([^\\/]+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPhelloworld": "nxtPhello-world",
             },
           },
           {
             "namedRegex": "^/index/(?<nxtPslug>.+?)(?:/)?$",
             "page": "/index/[...slug]",
             "regex": "^\\/index\\/(.+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPslug": "nxtPslug",
             },
           },
           {
             "namedRegex": "^/on\\-mount/(?<nxtPpost>[^/]+?)(?:/)?$",
             "page": "/on-mount/[post]",
             "regex": "^\\/on\\-mount\\/([^\\/]+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPpost": "nxtPpost",
             },
           },
           {
             "namedRegex": "^/p1/p2/all\\-ssg/(?<nxtPrest>.+?)(?:/)?$",
             "page": "/p1/p2/all-ssg/[...rest]",
             "regex": "^\\/p1\\/p2\\/all\\-ssg\\/(.+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPrest": "nxtPrest",
             },
           },
           {
             "namedRegex": "^/p1/p2/all\\-ssr/(?<nxtPrest>.+?)(?:/)?$",
             "page": "/p1/p2/all-ssr/[...rest]",
             "regex": "^\\/p1\\/p2\\/all\\-ssr\\/(.+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPrest": "nxtPrest",
             },
           },
           {
             "namedRegex": "^/p1/p2/nested\\-all\\-ssg/(?<nxtPrest>.+?)(?:/)?$",
             "page": "/p1/p2/nested-all-ssg/[...rest]",
             "regex": "^\\/p1\\/p2\\/nested\\-all\\-ssg\\/(.+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPrest": "nxtPrest",
             },
           },
           {
             "namedRegex": "^/p1/p2/predefined\\-ssg/(?<nxtPrest>.+?)(?:/)?$",
             "page": "/p1/p2/predefined-ssg/[...rest]",
             "regex": "^\\/p1\\/p2\\/predefined\\-ssg\\/(.+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPrest": "nxtPrest",
             },
           },
           {
             "namedRegex": "^/(?<nxtPname>[^/]+?)(?:/)?$",
             "page": "/[name]",
             "regex": "^\\/([^\\/]+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPname": "nxtPname",
             },
           },
           {
             "namedRegex": "^/(?<nxtPname>[^/]+?)/comments(?:/)?$",
             "page": "/[name]/comments",
             "regex": "^\\/([^\\/]+?)\\/comments(?:\\/)?$",
             "routeKeys": {
               "nxtPname": "nxtPname",
             },
           },
           {
             "namedRegex": "^/(?<nxtPname>[^/]+?)/on\\-mount\\-redir(?:/)?$",
             "page": "/[name]/on-mount-redir",
             "regex": "^\\/([^\\/]+?)\\/on\\-mount\\-redir(?:\\/)?$",
             "routeKeys": {
               "nxtPname": "nxtPname",
             },
           },
           {
             "namedRegex": "^/(?<nxtPname>[^/]+?)/(?<nxtPcomment>[^/]+?)(?:/)?$",
             "page": "/[name]/[comment]",
             "regex": "^\\/([^\\/]+?)\\/([^\\/]+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPcomment": "nxtPcomment",
               "nxtPname": "nxtPname",
             },
           },
           {
             "namedRegex": "^/(?<nxtPname>[^/]+?)/(?<nxtPcomment>[^/]+?)/(?<nxtPrest>.+?)(?:/)?$",
             "page": "/[name]/[comment]/[...rest]",
             "regex": "^\\/([^\\/]+?)\\/([^\\/]+?)\\/(.+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPcomment": "nxtPcomment",
               "nxtPname": "nxtPname",
               "nxtPrest": "nxtPrest",
             },
           },
         ],
         "headers": [],
         "onMatchHeaders": [],
         "pages404": true,
         "ppr": {
           "chain": {
             "headers": {
               "next-resume": "1",
             },
           },
         },
         "redirects": [
           {
             "destination": "/:path+",
             "internal": true,
             "priority": true,
             "regex": "^(?:/((?:[^/]+?)(?:/(?:[^/]+?))*))/$",
             "source": "/:path+/",
             "statusCode": 308,
           },
         ],
         "rewriteHeaders": {
           "pathHeader": "x-nextjs-rewritten-path",
           "queryHeader": "x-nextjs-rewritten-query",
         },
         "rewrites": {
           "afterFiles": [],
           "beforeFiles": [],
           "fallback": [],
         },
         "rsc": {
           "clientParamParsing": true,
           "contentTypeHeader": "text/x-component",
           "didPostponeHeader": "x-nextjs-postponed",
           "dynamicRSCPrerender": true,
           "header": "rsc",
           "prefetchHeader": "next-router-prefetch",
           "prefetchSegmentDirSuffix": ".segments",
           "prefetchSegmentHeader": "next-router-segment-prefetch",
           "prefetchSegmentSuffix": ".segment.rsc",
           "suffix": ".rsc",
           "varyHeader": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch",
         },
         "staticRoutes": [
           {
             "namedRegex": "^/(?:/)?$",
             "page": "/",
             "regex": "^/(?:/)?$",
             "routeKeys": {},
           },
           {
             "namedRegex": "^/another(?:/)?$",
             "page": "/another",
             "regex": "^/another(?:/)?$",
             "routeKeys": {},
           },
         ],
         "version": 3,
       }
      `
        )
      } else {
        await expectInlineSnapshot(
          normalizedManifest,
          `
       {
         "appType": "pages",
         "basePath": "",
         "caseSensitive": false,
         "dataRoutes": [
           {
             "dataRouteRegex": "^\\/_next\\/data\\/BUILD_ID\\/b\\/([^\\/]+?)\\.json$",
             "namedDataRouteRegex": "^/_next/data/BUILD_ID/b/(?<nxtP123>[^/]+?)\\.json$",
             "page": "/b/[123]",
             "routeKeys": {
               "nxtP123": "nxtP123",
             },
           },
           {
             "dataRouteRegex": "^\\/_next\\/data\\/BUILD_ID\\/c\\/([^\\/]+?)\\.json$",
             "namedDataRouteRegex": "^/_next/data/BUILD_ID/c/(?<a>[^/]+?)\\.json$",
             "page": "/c/[alongparamnameshouldbeallowedeventhoughweird]",
             "routeKeys": {
               "a": "nxtPalongparamnameshouldbeallowedeventhoughweird",
             },
           },
           {
             "dataRouteRegex": "^\\/_next\\/data\\/BUILD_ID\\/p1\\/p2\\/all\\-ssg\\/(.+?)\\.json$",
             "namedDataRouteRegex": "^/_next/data/BUILD_ID/p1/p2/all\\-ssg/(?<nxtPrest>.+?)\\.json$",
             "page": "/p1/p2/all-ssg/[...rest]",
             "routeKeys": {
               "nxtPrest": "nxtPrest",
             },
           },
           {
             "dataRouteRegex": "^\\/_next\\/data\\/BUILD_ID\\/p1\\/p2\\/nested\\-all\\-ssg\\/(.+?)\\.json$",
             "namedDataRouteRegex": "^/_next/data/BUILD_ID/p1/p2/nested\\-all\\-ssg/(?<nxtPrest>.+?)\\.json$",
             "page": "/p1/p2/nested-all-ssg/[...rest]",
             "routeKeys": {
               "nxtPrest": "nxtPrest",
             },
           },
           {
             "dataRouteRegex": "^\\/_next\\/data\\/BUILD_ID\\/p1\\/p2\\/predefined\\-ssg\\/(.+?)\\.json$",
             "namedDataRouteRegex": "^/_next/data/BUILD_ID/p1/p2/predefined\\-ssg/(?<nxtPrest>.+?)\\.json$",
             "page": "/p1/p2/predefined-ssg/[...rest]",
             "routeKeys": {
               "nxtPrest": "nxtPrest",
             },
           },
           {
             "dataRouteRegex": "^\\/_next\\/data\\/BUILD_ID\\/([^\\/]+?)\\/([^\\/]+?)\\/(.+?)\\.json$",
             "namedDataRouteRegex": "^/_next/data/BUILD_ID/(?<nxtPname>[^/]+?)/(?<nxtPcomment>[^/]+?)/(?<nxtPrest>.+?)\\.json$",
             "page": "/[name]/[comment]/[...rest]",
             "routeKeys": {
               "nxtPcomment": "nxtPcomment",
               "nxtPname": "nxtPname",
               "nxtPrest": "nxtPrest",
             },
           },
         ],
         "dynamicRoutes": [
           {
             "namedRegex": "^/b/(?<nxtP123>[^/]+?)(?:/)?$",
             "page": "/b/[123]",
             "regex": "^\\/b\\/([^\\/]+?)(?:\\/)?$",
             "routeKeys": {
               "nxtP123": "nxtP123",
             },
           },
           {
             "namedRegex": "^/blog/(?<nxtPname>[^/]+?)/comment/(?<nxtPid>[^/]+?)(?:/)?$",
             "page": "/blog/[name]/comment/[id]",
             "regex": "^\\/blog\\/([^\\/]+?)\\/comment\\/([^\\/]+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPid": "nxtPid",
               "nxtPname": "nxtPname",
             },
           },
           {
             "namedRegex": "^/c/(?<a>[^/]+?)(?:/)?$",
             "page": "/c/[alongparamnameshouldbeallowedeventhoughweird]",
             "regex": "^\\/c\\/([^\\/]+?)(?:\\/)?$",
             "routeKeys": {
               "a": "nxtPalongparamnameshouldbeallowedeventhoughweird",
             },
           },
           {
             "namedRegex": "^/catchall\\-dash/(?<nxtPhelloworld>.+?)(?:/)?$",
             "page": "/catchall-dash/[...hello-world]",
             "regex": "^\\/catchall\\-dash\\/(.+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPhelloworld": "nxtPhello-world",
             },
           },
           {
             "namedRegex": "^/d/(?<nxtPid>[^/]+?)(?:/)?$",
             "page": "/d/[id]",
             "regex": "^\\/d\\/([^\\/]+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPid": "nxtPid",
             },
           },
           {
             "namedRegex": "^/dash/(?<nxtPhelloworld>[^/]+?)(?:/)?$",
             "page": "/dash/[hello-world]",
             "regex": "^\\/dash\\/([^\\/]+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPhelloworld": "nxtPhello-world",
             },
           },
           {
             "namedRegex": "^/index/(?<nxtPslug>.+?)(?:/)?$",
             "page": "/index/[...slug]",
             "regex": "^\\/index\\/(.+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPslug": "nxtPslug",
             },
           },
           {
             "namedRegex": "^/on\\-mount/(?<nxtPpost>[^/]+?)(?:/)?$",
             "page": "/on-mount/[post]",
             "regex": "^\\/on\\-mount\\/([^\\/]+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPpost": "nxtPpost",
             },
           },
           {
             "namedRegex": "^/p1/p2/all\\-ssg/(?<nxtPrest>.+?)(?:/)?$",
             "page": "/p1/p2/all-ssg/[...rest]",
             "regex": "^\\/p1\\/p2\\/all\\-ssg\\/(.+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPrest": "nxtPrest",
             },
           },
           {
             "namedRegex": "^/p1/p2/all\\-ssr/(?<nxtPrest>.+?)(?:/)?$",
             "page": "/p1/p2/all-ssr/[...rest]",
             "regex": "^\\/p1\\/p2\\/all\\-ssr\\/(.+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPrest": "nxtPrest",
             },
           },
           {
             "namedRegex": "^/p1/p2/nested\\-all\\-ssg/(?<nxtPrest>.+?)(?:/)?$",
             "page": "/p1/p2/nested-all-ssg/[...rest]",
             "regex": "^\\/p1\\/p2\\/nested\\-all\\-ssg\\/(.+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPrest": "nxtPrest",
             },
           },
           {
             "namedRegex": "^/p1/p2/predefined\\-ssg/(?<nxtPrest>.+?)(?:/)?$",
             "page": "/p1/p2/predefined-ssg/[...rest]",
             "regex": "^\\/p1\\/p2\\/predefined\\-ssg\\/(.+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPrest": "nxtPrest",
             },
           },
           {
             "namedRegex": "^/(?<nxtPname>[^/]+?)(?:/)?$",
             "page": "/[name]",
             "regex": "^\\/([^\\/]+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPname": "nxtPname",
             },
           },
           {
             "namedRegex": "^/(?<nxtPname>[^/]+?)/comments(?:/)?$",
             "page": "/[name]/comments",
             "regex": "^\\/([^\\/]+?)\\/comments(?:\\/)?$",
             "routeKeys": {
               "nxtPname": "nxtPname",
             },
           },
           {
             "namedRegex": "^/(?<nxtPname>[^/]+?)/on\\-mount\\-redir(?:/)?$",
             "page": "/[name]/on-mount-redir",
             "regex": "^\\/([^\\/]+?)\\/on\\-mount\\-redir(?:\\/)?$",
             "routeKeys": {
               "nxtPname": "nxtPname",
             },
           },
           {
             "namedRegex": "^/(?<nxtPname>[^/]+?)/(?<nxtPcomment>[^/]+?)(?:/)?$",
             "page": "/[name]/[comment]",
             "regex": "^\\/([^\\/]+?)\\/([^\\/]+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPcomment": "nxtPcomment",
               "nxtPname": "nxtPname",
             },
           },
           {
             "namedRegex": "^/(?<nxtPname>[^/]+?)/(?<nxtPcomment>[^/]+?)/(?<nxtPrest>.+?)(?:/)?$",
             "page": "/[name]/[comment]/[...rest]",
             "regex": "^\\/([^\\/]+?)\\/([^\\/]+?)\\/(.+?)(?:\\/)?$",
             "routeKeys": {
               "nxtPcomment": "nxtPcomment",
               "nxtPname": "nxtPname",
               "nxtPrest": "nxtPrest",
             },
           },
         ],
         "headers": [],
         "onMatchHeaders": [],
         "pages404": true,
         "redirects": [
           {
             "destination": "/:path+",
             "internal": true,
             "priority": true,
             "regex": "^(?:/((?:[^/]+?)(?:/(?:[^/]+?))*))/$",
             "source": "/:path+/",
             "statusCode": 308,
           },
         ],
         "rewriteHeaders": {
           "pathHeader": "x-nextjs-rewritten-path",
           "queryHeader": "x-nextjs-rewritten-query",
         },
         "rewrites": {
           "afterFiles": [],
           "beforeFiles": [],
           "fallback": [],
         },
         "rsc": {
           "clientParamParsing": false,
           "contentTypeHeader": "text/x-component",
           "didPostponeHeader": "x-nextjs-postponed",
           "dynamicRSCPrerender": false,
           "header": "rsc",
           "prefetchHeader": "next-router-prefetch",
           "prefetchSegmentDirSuffix": ".segments",
           "prefetchSegmentHeader": "next-router-segment-prefetch",
           "prefetchSegmentSuffix": ".segment.rsc",
           "suffix": ".rsc",
           "varyHeader": "rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch",
         },
         "staticRoutes": [
           {
             "namedRegex": "^/(?:/)?$",
             "page": "/",
             "regex": "^/(?:/)?$",
             "routeKeys": {},
           },
           {
             "namedRegex": "^/another(?:/)?$",
             "page": "/another",
             "regex": "^/another(?:/)?$",
             "routeKeys": {},
           },
         ],
         "version": 3,
       }
      `
        )
      }
    })

    test('should output a pages-manifest correctly', async () => {
      const manifest = JSON.parse(
        await next.call<string>('readFile', '.next/server/pages-manifest.json')
      )

      await expectInlineSnapshot(
        manifest,
        `
       {
         "/": "pages/index.html",
         "/404": "pages/404.html",
         "/[name]": "pages/[name].js",
         "/[name]/[comment]": "pages/[name]/[comment].js",
         "/[name]/[comment]/[...rest]": "pages/[name]/[comment]/[...rest].js",
         "/[name]/comments": "pages/[name]/comments.js",
         "/[name]/on-mount-redir": "pages/[name]/on-mount-redir.html",
         "/_app": "pages/_app.js",
         "/_document": "pages/_document.js",
         "/_error": "pages/_error.js",
         "/another": "pages/another.html",
         "/b/[123]": "pages/b/[123].js",
         "/blog/[name]/comment/[id]": "pages/blog/[name]/comment/[id].js",
         "/c/[alongparamnameshouldbeallowedeventhoughweird]": "pages/c/[alongparamnameshouldbeallowedeventhoughweird].js",
         "/catchall-dash/[...hello-world]": "pages/catchall-dash/[...hello-world].html",
         "/d/[id]": "pages/d/[id].html",
         "/dash/[hello-world]": "pages/dash/[hello-world].html",
         "/index/[...slug]": "pages/index/[...slug].html",
         "/on-mount/[post]": "pages/on-mount/[post].html",
         "/p1/p2/all-ssg/[...rest]": "pages/p1/p2/all-ssg/[...rest].js",
         "/p1/p2/all-ssr/[...rest]": "pages/p1/p2/all-ssr/[...rest].js",
         "/p1/p2/nested-all-ssg/[...rest]": "pages/p1/p2/nested-all-ssg/[...rest].js",
         "/p1/p2/predefined-ssg/[...rest]": "pages/p1/p2/predefined-ssg/[...rest].js",
       }
      `
      )
    })
  }
}
