// Ported from test/e2e/app-dir/segment-cache/runtime-prerender-cache-warming/runtime-prerender-cache-warming.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../../support/open.ts'
import { loadRepoHelper } from '../../../../../support/overlay.ts'
import { createRouterAct } from '../../../../../support/router-act.ts'
import { expectText, readText } from '../element-text.util.ts'

const { UNEXPECTED_CACHE_MISS_MESSAGE } = await loadRepoHelper<
  typeof import('../../../../../../packages/next/src/server/use-cache/use-cache-errors.ts')
>('packages/next/src/server/use-cache/use-cache-errors.ts')

// Deploy mode exclusion: This suite asserts local server CLI output.
test.describe('runtime prerender cache warming', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/segment-cache/runtime-prerender-cache-warming/runtime-prerender-cache-warming.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test.skip('no prefetching in dev', () => {})
    return
  }

  test('does not report a cache miss when prefetching the shell of a cached page that reads static params', async ({
    browser,
  }) => {
    let page!: LivePage
    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        page = p
      },
    })
    const act = createRouterAct(page, { includeAppShellRequests: true })

    // Load the App Shell for /slug/[slug].
    // Shells cannot access params, so the page gets them as a hanging input.
    await act(async () => {
      await browser.locator('input[data-link-accordion="/slug/prerendered"]').click()
    }, [
      {
        includes: 'Slug: prerendered',
        block: 'reject',
      },
    ])

    // The App Shell request renders the runtime shell of the /slug/[slug] route.
    // The page is a `'use cache'` page that awaits static params and params
    // should be a hanging input in the final prerender.
    // If the prospective (cache-warming) prerender resolved params instead of
    // leaving them hanging, the cached page's key would differ between the two
    // prerenders and the final prerender would log an "Unexpected cache miss"
    // warning and degrade the cached segment to a dynamic hole.
    expect(await next.get<string>('cliOutput')).not.toContain(UNEXPECTED_CACHE_MISS_MESSAGE)

    // When we navigate, params become available.
    await act(() => browser.locator('a[href="/slug/prerendered"]').click())
    await expectText(browser, '#slug', 'Slug: prerendered')
  })

  test('prefetch() is a hanging input when passed to a cache in a runtime shell', async ({
    browser,
  }) => {
    let page!: LivePage
    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        page = p
      },
    })
    const act = createRouterAct(page, { includeAppShellRequests: true })

    // Load the App Shell for the page.
    // It should include the result of the cache.
    await act(async () => {
      await browser.locator('input[data-link-accordion="/pass-prefetch-to-cache"]').click()
    }, [
      {
        includes: 'Cached data',
        kind: 'runtime',
      },
    ])

    expect(await next.get<string>('cliOutput')).not.toContain(UNEXPECTED_CACHE_MISS_MESSAGE)

    // Navigate, but capture the result of the cache as shown in the shell.
    const cachedDataInShell = await act(async () => {
      await browser.locator('a[href="/pass-prefetch-to-cache"]').click()
      return readText(browser, '#cached-data')
    })

    // prefetch() was a hanging input in the shell, but resolves in a navigation,
    // so the keys don't match and we should get a fresh cache result.
    const cachedDataInNavigation = await readText(browser, '#cached-data')
    expect(cachedDataInShell).not.toEqual(cachedDataInNavigation)
  })

  test('navigation() is a hanging input when passed to a cache in both a runtime shell and prefetch', async ({
    browser,
  }) => {
    let page!: LivePage
    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        page = p
      },
    })
    const act = createRouterAct(page, { includeAppShellRequests: true })

    // Prefetch the page.
    // It should include the result of the cache.
    await act(async () => {
      await browser.locator('input[data-link-accordion="/pass-navigation-to-cache"]').click()
    }, [
      // We assert on shells and prefetch behavior in one go,
      // because the router fetches both, in two request.
      // Shell
      {
        includes: 'Cached data',
        kind: 'runtime',
      },
      // Prefetch
      {
        includes: 'Cached data',
        kind: 'runtime',
      },
    ])

    expect(await next.get<string>('cliOutput')).not.toContain(UNEXPECTED_CACHE_MISS_MESSAGE)

    // Navigate, but capture the result of the cache as shown in the shell.
    const cachedDataInShell = await act(async () => {
      await browser.locator('a[href="/pass-navigation-to-cache"]').click()
      return readText(browser, '#cached-data')
    })

    // navigation() was a hanging input in the shell, but resolves in a navigation,
    // so the keys don't match and we should get a fresh cache result.
    const cachedDataInNavigation = await readText(browser, '#cached-data')
    expect(cachedDataInShell).not.toEqual(cachedDataInNavigation)
  })

  test('caches hidden behind prefetch() are not warmed when rendering a runtime shell', async ({
    browser,
  }) => {
    let page!: LivePage
    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        page = p
      },
    })
    const act = createRouterAct(page, { includeAppShellRequests: true })
    const beforeShellIx = (await next.get<string>('cliOutput')).length

    // Load the shell for the page.
    await act(async () => {
      await browser.locator('input[data-link-accordion="/lazy-data-in-shell"]').click()
    }, [
      {
        includes: 'This page gates caches behind prefetch and navigation.',
        kind: 'runtime',
      },
      {
        includes: 'Prefetch data',
        block: 'reject',
      },
      {
        includes: 'Navigation data',
        block: 'reject',
      },
    ])

    // The caches should not have been warmed, because the prospective prerender
    // for a shell shouldn't resolve prefetch() or navigation().
    const shellLogs = (await next.get<string>('cliOutput')).slice(beforeShellIx)
    expect(shellLogs).not.toContain('cachedFn :: after prefetch')
    expect(shellLogs).not.toContain('cachedFn :: after navigation')

    const beforeNavigationIx = (await next.get<string>('cliOutput')).length
    // Navigate, which should run the caches and thus print the logs.
    await act(() => browser.locator('a[href="/lazy-data-in-shell"]').click())
    const navigationLogs = (await next.get<string>('cliOutput')).slice(beforeNavigationIx)
    expect(navigationLogs).toContain('cachedFn :: after prefetch')
    expect(navigationLogs).toContain('cachedFn :: after navigation')
  })

  test('caches hidden behind navigation() are not warmed when rendering a runtime shell or prefetch', async ({
    browser,
  }) => {
    let page!: LivePage
    await openPage(browser, next, '/', {
      beforePageLoad(p) {
        page = p
      },
    })
    const act = createRouterAct(page, { includeAppShellRequests: true })
    const beforePrefetchIx = (await next.get<string>('cliOutput')).length

    // Load the shell for the page.
    await act(async () => {
      await browser.locator('input[data-link-accordion="/lazy-data-in-prefetch"]').click()
    }, [
      // Shell
      {
        includes: 'This page gates caches behind prefetch and navigation.',
        kind: 'runtime',
      },
      // Prefetch
      {
        includes: 'Prefetch data',
        kind: 'runtime',
      },
      {
        includes: 'Navigation data',
        block: 'reject',
      },
    ])

    const shellAndPrefetchLogs = (await next.get<string>('cliOutput')).slice(beforePrefetchIx)
    // The cache behind prefetch() should've been warmed in the prefetch request.
    expect(shellAndPrefetchLogs).toContain('cachedFn :: after prefetch')
    // The cache behind navigation() should not have been warmed.
    expect(shellAndPrefetchLogs).not.toContain('cachedFn :: after navigation')

    const beforeNavigationIx = (await next.get<string>('cliOutput')).length

    // Navigate, which should run the caches and thus print the logs.
    await act(() => browser.locator('a[href="/lazy-data-in-prefetch"]').click())
    const navigationLogs = (await next.get<string>('cliOutput')).slice(beforeNavigationIx)
    // Already warmed by the prefetch request, and logs are not replayed.
    expect(navigationLogs).not.toContain('cachedFn :: after prefetch')
    // New in this request.
    expect(navigationLogs).toContain('cachedFn :: after navigation')
  })

  test.describe('hanging props in cached pages in runtime shells', () => {
    test('a public-cache page that awaits params becomes dynamic during a runtime shell prerender', async ({
      browser,
    }) => {
      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      // Load the shell for the page.
      // It contains a public cache that reads params, which are not available in a shell.
      await act(async () => {
        await browser.locator('input[data-link-accordion="/params-in-public-cache/1"]').click()
      }, [
        // The Shell should only the fallback for the page, not the page itself --
        // The cache entry should be aborted as dynamic during cache filling,
        // otherwise it would hang and time out.
        {
          includes: 'page-loading',
          kind: 'runtime',
        },
        {
          includes: 'Slug:',
          block: 'reject',
        },
      ])

      expectNoCacheFillTimeout(await next.get<string>('cliOutput'))

      // Navigate.
      await act(async () => {
        await browser.locator('a[href="/params-in-public-cache/1"]').click()
        // The page is blocking, so we should show loading.tsx instead.
        await expectText(browser, '#page-loading', 'Loading page...')
      })

      // After navigating, the full cache entry (including the param) should be visible.
      await expectText(browser, '#slug', 'Slug: 1')
    })

    test('a private-cache page that awaits params becomes dynamic during a runtime shell prerender', async ({
      browser,
    }) => {
      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      // Load the shell for the page.
      // It contains a private cache that reads params, which are not available in a shell.
      await act(async () => {
        await browser.locator('input[data-link-accordion="/params-in-private-cache/1"]').click()
      }, [
        // The Shell should only the fallback for the page, not the page itself --
        // The cache entry should be aborted as dynamic during cache filling,
        // otherwise it would hang and time out.
        {
          includes: 'page-loading',
          kind: 'runtime',
        },
        {
          includes: 'Slug:',
          block: 'reject',
        },
      ])

      expectNoCacheFillTimeout(await next.get<string>('cliOutput'))

      // Navigate.
      await act(async () => {
        await browser.locator('a[href="/params-in-private-cache/1"]').click()
        // The page is blocking, so we should show loading.tsx instead.
        await expectText(browser, '#page-loading', 'Loading page...')
      })

      // After navigating, the full cache entry (including the param) should be visible.
      await expectText(browser, '#slug', 'Slug: 1')
    })

    test('a private-cache page that awaits search params becomes dynamic during a runtime shell prerender', async ({
      browser,
    }) => {
      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      // Load the shell for the page.
      // It contains a private cache that reads params, which are not available in a shell.
      await act(async () => {
        await browser
          .locator('input[data-link-accordion="/search-params-in-private-cache?foo=bar"]')
          .click()
      }, [
        // The Shell should only the fallback for the page, not the page itself --
        // The cache entry should be aborted as dynamic during cache filling,
        // otherwise it would hang and time out.
        {
          includes: 'page-loading',
          kind: 'runtime',
        },
        {
          includes: 'Search:',
          block: 'reject',
        },
      ])

      expectNoCacheFillTimeout(await next.get<string>('cliOutput'))

      // Navigate.
      await act(async () => {
        await browser.locator('a[href="/search-params-in-private-cache?foo=bar"]').click()
        // The page is blocking, so we should show loading.tsx instead.
        await expectText(browser, '#page-loading', 'Loading page...')
      })

      // After navigating, the full cache entry (including the search params) should be visible.
      await expectText(browser, '#search', `Search: ${JSON.stringify({ foo: 'bar' })}`)
    })
  })
})

function expectNoCacheFillTimeout(cliOutput: string) {
  expect(cliOutput).not.toContain('Filling a cache during prerender timed out')
}
