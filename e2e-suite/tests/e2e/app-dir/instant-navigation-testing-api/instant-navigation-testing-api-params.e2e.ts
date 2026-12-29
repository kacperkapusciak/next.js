// Ported from test/e2e/app-dir/instant-navigation-testing-api/instant-navigation-testing-api-params.test.ts
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import {
  instant,
  setupInstantNavigationTesting,
  visible,
} from './instant-navigation-testing-api.util.ts'

const source =
  'test/e2e/app-dir/instant-navigation-testing-api/instant-navigation-testing-api-params.test.ts'

const { openPage } = setupInstantNavigationTesting()

test.describe('instant-navigation-testing-api', () => {
  const next = createNextApp({
    source,
    setup: { files: fileRef('fixtures/default') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Cookies are session data carried by the app shell, so on a client
  // navigation they ARE available in the instant shell — unless a param is read
  // before the cookie, which makes the app-shell render suspend at the
  // (withheld) param before it reaches the cookie. On a full page load the
  // document render defers the cookie regardless.
  test.describe('cookies in the instant shell', () => {
    // Skipped: `/cookies-page` is a non-partial route (it opts into neither
    // `partialPrefetching` nor a per-route `prefetch`/`instant` config), so its
    // speculative static prefetch is fuller than the app-shell render and
    // supersedes it in the segment cache if it's applied last. The cookie that
    // only the app shell carries is dropped before it reaches the instant
    // shell, and #95150's shell handling only engages under partial
    // prefetching, so it does not cover this case.
    //
    // If we later detect that a route reads cookies during app-shell
    // generation, we should opt it into either partial prefetching, so that
    // only the app shell is fetched on the client, or runtime prefetching, so
    // that a speculative prefetch can never regress the content an app shell
    // initially showed, and cookie-dependent content is not removed once a
    // speculative prefetch (for a link whose instant app shell we already
    // displayed) has settled.
    test.skip('includes app-shell cookie values in the instant shell during client navigation', async ({
      browser,
    }) => {
      const page = await openPage(browser, next, '/', {
        cookies: [{ name: 'testCookie', value: 'hello' }],
      })

      await instant(page, async () => {
        await browser.locator('#link-to-cookies-page').click()

        const title = browser.locator('[data-testid="cookies-page-title"]')
        await title.waitFor(visible)

        // Cookies are session data in the app shell, and nothing gates them,
        // so the value should be available inside the instant scope.
        const cookieValue = browser.locator('[data-testid="cookie-value"]')
        // Expected-failing today (see the note above): the cookie never reaches
        // the shell, so cap the wait rather than spend the default 60s on a
        // known timeout. A real fix puts the cookie in the same captured shell
        // as the title above, so it surfaces well within this.
        await cookieValue.waitFor({ state: 'visible', timeout: 3000 })
        await expect(cookieValue).toContainText('testCookie: hello')
      })
    })

    test('excludes a cookie read after a param access from the instant shell during client navigation', async ({
      browser,
    }) => {
      const page = await openPage(browser, next, '/', {
        cookies: [{ name: 'testCookie', value: 'hello' }],
      })

      await instant(page, async () => {
        await browser.locator('#link-to-cookies-with-param').click()

        const title = browser.locator('[data-testid="cookies-param-title"]')
        await title.waitFor(visible)

        // The component awaits `params` before `cookies()`. The app shell
        // withholds params, so it suspends before the cookie read — the cookie
        // value is NOT in the instant shell; its Suspense fallback is shown.
        const fallback = browser.locator('[data-testid="cookies-param-fallback"]')
        await fallback.waitFor(visible)
        expect(await browser.locator('[data-testid="cookies-param-value"]').count()).toBe(0)
      })

      // After exiting the instant scope, the cookie value streams in.
      const cookieValue = browser.locator('[data-testid="cookies-param-value"]')
      await cookieValue.waitFor(visible)
      await expect(cookieValue).toContainText('testCookie: hello')
    })

    test('does not include cookie values in instant shell during page load', async ({
      browser,
    }) => {
      const page = await openPage(browser, next, '/', {
        cookies: [{ name: 'testCookie', value: 'hello' }],
      })

      await instant(page, async () => {
        await browser.locator('#plain-link-to-cookies-page').click()

        const title = browser.locator('[data-testid="cookies-page-title"]')
        await title.waitFor(visible)

        const fallback = browser.locator('[data-testid="cookies-fallback"]')
        await fallback.waitFor(visible)

        const cookieValue = browser.locator('[data-testid="cookie-value"]')
        expect(await cookieValue.count()).toBe(0)
      })

      // After exiting instant scope, cookie value streams in
      const cookieValue = browser.locator('[data-testid="cookie-value"]')
      await cookieValue.waitFor({ state: 'visible', timeout: 10000 })
      await expect(cookieValue).toContainText('testCookie: hello')
    })
  })

  // Verifies that search params are excluded from the instant navigation shell.
  // The shell should only contain static content — these runtime values should
  // be blocked behind a Suspense boundary until the instant lock is released.
  // (Cookies are session data carried by the app shell, and dynamic route
  // params without `generateStaticParams` are covered separately below.)
  //
  // The route reads the search param inside a <Suspense> boundary without
  // opting into `instant: { prefetch: 'runtime' }`. During the instant scope,
  // the static page title should be visible and the Suspense fallback should be
  // shown, but the resolved value should NOT be present.
  test.describe('search params are excluded from instant shell', () => {
    test('does not include search param values in instant shell during client navigation', async ({
      browser,
    }) => {
      const page = await openPage(browser, next, '/')

      await instant(page, async () => {
        await browser.locator('#link-to-search-params').click()

        // Static page title is visible
        const title = browser.locator('[data-testid="search-params-title"]')
        await title.waitFor(visible)

        // Suspense fallback is visible
        const fallback = browser.locator('[data-testid="search-params-fallback"]')
        await fallback.waitFor(visible)

        // Search param content is NOT in the shell
        const searchParamContent = browser.locator('[data-testid="search-param-content"]')
        expect(await searchParamContent.count()).toBe(0)
      })

      // After exiting instant scope, search param content streams in
      const searchParamContent = browser.locator('[data-testid="search-param-content"]')
      await searchParamContent.waitFor(visible)
      await expect(searchParamContent).toContainText('foo: bar')
    })

    test('does not include search param values in instant shell during page load', async ({
      browser,
    }) => {
      const page = await openPage(browser, next, '/')

      await instant(page, async () => {
        await browser.locator('#plain-link-to-search-params').click()

        // Static page title is visible
        const title = browser.locator('[data-testid="search-params-title"]')
        await title.waitFor(visible)

        // Suspense fallback is visible
        const fallback = browser.locator('[data-testid="search-params-fallback"]')
        await fallback.waitFor(visible)

        // Search param content is NOT in the shell
        const searchParamContent = browser.locator('[data-testid="search-param-content"]')
        expect(await searchParamContent.count()).toBe(0)
      })

      // After exiting instant scope, search param content streams in
      const searchParamContent = browser.locator('[data-testid="search-param-content"]')
      await searchParamContent.waitFor({ state: 'visible', timeout: 10000 })
      await expect(searchParamContent).toContainText('foo: bar')
    })
  })

  test.describe('statically generated params are included in instant shell', () => {
    test('includes statically generated param values in instant shell during client navigation', async ({
      browser,
    }) => {
      const page = await openPage(browser, next, '/')

      await instant(page, async () => {
        await browser.locator('#link-to-static-params').click()

        // Static page title is visible
        const title = browser.locator('[data-testid="static-params-title"]')
        await title.waitFor(visible)

        // Param value IS in the shell (slug 'hello' is in generateStaticParams)
        const paramValue = browser.locator('[data-testid="static-param-value"]')
        await paramValue.waitFor(visible)
        await expect(paramValue).toContainText('slug: hello')

        // Suspense fallback is NOT visible
        const fallback = browser.locator('[data-testid="static-params-fallback"]')
        expect(await fallback.count()).toBe(0)
      })
    })

    test('includes statically generated param values in instant shell during page load', async ({
      browser,
    }) => {
      const page = await openPage(browser, next, '/')

      await instant(page, async () => {
        await browser.locator('#plain-link-to-static-params').click()

        // Static page title is visible
        const title = browser.locator('[data-testid="static-params-title"]')
        await title.waitFor(visible)

        // Param value IS in the shell (slug 'hello' is in generateStaticParams)
        const paramValue = browser.locator('[data-testid="static-param-value"]')
        await paramValue.waitFor(visible)
        await expect(paramValue).toContainText('slug: hello')

        // Suspense fallback is NOT visible
        const fallback = browser.locator('[data-testid="static-params-fallback"]')
        expect(await fallback.count()).toBe(0)
      })
    })
  })

  // A route with no `generateStaticParams` is never fallback-upgradeable, so a
  // concrete param render is never cached back into the static prefetch shell.
  // The param read therefore stays a dynamic write behind the Suspense boundary
  // and is gated by the instant lock — it must never appear in the instant
  // shell, regardless of how the navigation is triggered. (A route that does
  // define `generateStaticParams` is exercised above; there a non-listed param
  // legitimately upgrades to static after its first render, so it is not a
  // reliable runtime value to assert exclusion on.)
  test.describe('dynamic route params without generateStaticParams are excluded from instant shell', () => {
    test('during client navigation', async ({ browser }) => {
      const page = await openPage(browser, next, '/')

      await instant(page, async () => {
        await browser.locator('#link-to-ungenerated-params').click()

        // Suspense fallback is visible in the instant shell
        const fallback = browser.locator('[data-testid="ungenerated-params-fallback"]')
        await fallback.waitFor(visible)

        // The resolved param value must not be present in the shell
        const paramValue = browser.locator('[data-testid="ungenerated-param-value"]')
        expect(await paramValue.count()).toBe(0)
      })

      // After the instant scope exits, the param value streams in normally
      const paramValue = browser.locator('[data-testid="ungenerated-param-value"]')
      await paramValue.waitFor(visible)
      await expect(paramValue).toContainText('slug: anything')
    })

    test('during page load', async ({ browser }) => {
      const page = await openPage(browser, next, '/')

      await instant(page, async () => {
        await browser.locator('#plain-link-to-ungenerated-params').click()

        // Static page title is visible
        const title = browser.locator('[data-testid="ungenerated-params-title"]')
        await title.waitFor(visible)

        // Suspense fallback is visible
        const fallback = browser.locator('[data-testid="ungenerated-params-fallback"]')
        await fallback.waitFor(visible)

        // The resolved param value must not be present in the shell
        const paramValue = browser.locator('[data-testid="ungenerated-param-value"]')
        expect(await paramValue.count()).toBe(0)
      })

      // After exiting instant scope, the param value streams in
      const paramValue = browser.locator('[data-testid="ungenerated-param-value"]')
      await paramValue.waitFor({ state: 'visible', timeout: 10000 })
      await expect(paramValue).toContainText('slug: anything')
    })

    // A hover/intent prefetch must not cache resolved runtime data that then
    // leaks into the shell once the instant lock is acquired.
    test('does not leak runtime data from a hover prefetch', async ({ browser }) => {
      const page = await openPage(browser, next, '/')

      // Hover over the link to trigger an intent prefetch, then wait for it.
      await browser.locator('#link-to-ungenerated-params').hover()
      await setTimeout(3000)

      await instant(page, async () => {
        await browser.locator('#link-to-ungenerated-params').click()

        // Static page title is visible
        const title = browser.locator('[data-testid="ungenerated-params-title"]')
        await title.waitFor(visible)

        // Suspense fallback is visible
        const fallback = browser.locator('[data-testid="ungenerated-params-fallback"]')
        await fallback.waitFor(visible)

        // Param value is NOT in the shell, even though a hover prefetch ran
        // before the instant lock was acquired
        const paramValue = browser.locator('[data-testid="ungenerated-param-value"]')
        expect(await paramValue.count()).toBe(0)
      })

      // After exiting instant scope, the param value streams in
      const paramValue = browser.locator('[data-testid="ungenerated-param-value"]')
      await paramValue.waitFor(visible)
      await expect(paramValue).toContainText('slug: anything')
    })
  })

  test('does include dynamic route params in the instant shell when runtime prefetching is enabled', async ({
    browser,
  }) => {
    const page = await openPage(browser, next, '/')

    await instant(page, async () => {
      await browser.locator('#link-to-ungenerated-params-runtime').click()

      // The param value IS in the shell because the route opts into runtime
      // prefetching, so the prefetch resolves `slug` rather than returning
      // the generic fallback.
      const paramValue = browser.locator('[data-testid="ungenerated-param-runtime-value"]')
      await paramValue.waitFor(visible)
      await expect(paramValue).toContainText('slug: anything')

      // Suspense fallback is NOT visible
      const fallback = browser.locator('[data-testid="ungenerated-params-runtime-fallback"]')
      expect(await fallback.count()).toBe(0)
    })
  })

  // Two routes mix a `generateStaticParams`-covered param (`lang`) with an
  // uncovered one (`slug`); they differ in prefetch capability, which is what
  // each test exercises.
  //
  // `mixed-params` does NOT opt into runtime prefetching, so a normal (no
  // `prefetch` prop) navigation carries only the covered `lang` in the static
  // shell. Inside the instant scope `lang` is shown while the uncovered `slug`
  // and the request-time `connection()` sibling both stay deferred behind their
  // Suspense fallbacks. Because the route can never runtime-prefetch, `slug` is
  // deferred here.
  test('shows only the static param in the instant shell on a normal navigation to a mixed route', async ({
    browser,
  }) => {
    const page = await openPage(browser, next, '/')

    await instant(page, async () => {
      await browser.locator('#link-to-mixed-params').click()

      // The covered `lang` comes from the static shell.
      const lang = browser.locator('[data-testid="mixed-lang"]')
      await lang.waitFor(visible)
      await expect(lang).toContainText('lang: en')

      // The uncovered `slug` is a fallback param and there is no runtime
      // prefetch, so it stays on its Suspense fallback and its value is absent.
      await browser.locator('[data-testid="mixed-slug-fallback"]').waitFor(visible)
      expect(await browser.locator('[data-testid="mixed-slug-value"]').count()).toBe(0)

      // The request-time `connection()` sibling likewise stays on its fallback
      // and must not leak into the instant scope.
      await browser.locator('[data-testid="mixed-dynamic-fallback"]').waitFor(visible)
      expect(await browser.locator('[data-testid="mixed-dynamic-value"]').count()).toBe(0)
    })

    // After the lock releases, the uncovered `slug` and the request-time
    // content stream in.
    const slug = browser.locator('[data-testid="mixed-slug-value"]')
    await slug.waitFor(visible)
    await expect(slug).toContainText('slug: anything')
    await browser.locator('[data-testid="mixed-dynamic-value"]').waitFor(visible)
  })

  // With `prefetch` on the link, the runtime prefetch ('2') resolves ALL
  // params, so inside the instant scope both `lang` (static shell) and `slug`
  // (runtime prefetch) are shown, while the genuinely request-time
  // `connection()` sibling stays deferred until the lock releases.
  test('resolves the covered param from the static shell and the uncovered param from the runtime prefetch in a mixed route', async ({
    browser,
  }) => {
    const page = await openPage(browser, next, '/')

    await instant(page, async () => {
      await browser.locator('#link-to-mixed-params-runtime').click()

      // The generateStaticParams-covered `lang` comes from the static shell.
      const lang = browser.locator('[data-testid="mixed-lang"]')
      await lang.waitFor(visible)
      await expect(lang).toContainText('lang: en')

      // The uncovered `slug` is resolved by the runtime prefetch and surfaces
      // inside the instant scope.
      const slug = browser.locator('[data-testid="mixed-slug-value"]')
      await slug.waitFor(visible)
      await expect(slug).toContainText('slug: anything')

      // The request-time dynamic sibling stays on its fallback under the lock.
      await browser.locator('[data-testid="mixed-dynamic-fallback"]').waitFor(visible)
      expect(await browser.locator('[data-testid="mixed-dynamic-value"]').count()).toBe(0)
    })

    // After the lock releases, the request-time content streams in while both
    // params remain visible.
    await browser.locator('[data-testid="mixed-dynamic-value"]').waitFor(visible)
    await expect(browser.locator('[data-testid="mixed-lang"]')).toContainText('lang: en')
    await expect(browser.locator('[data-testid="mixed-slug-value"]')).toContainText(
      'slug: anything'
    )
  })
})
