// Ported from test/e2e/app-dir/segment-cache/prefetch-app-shell/prefetch-app-shell.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createRouterAct } from '../../../../../support/router-act.ts'
import { createNextApp, isNextDev, type NextAppOptions } from '../../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../../support/open.ts'
import { element } from '../segment-cache.util.ts'

// This suite asserts directly on App Shell prefetch responses, so every
// `createRouterAct` call passes `{ includeAppShellRequests: true }`. By default
// router-act ignores App Shell requests (those with `next-router-prefetch: '3'`)
// for assertion purposes, since the App Shell is conceptually part of the route
// rather than prefetch data. These tests are the exception that opts back in.
export function registerPrefetchAppShellTests({
  source,
  hostEnv,
}: Pick<NextAppOptions, 'source' | 'hostEnv'>) {
  test.describe('App Shell prefetching', () => {
    const next = createNextApp({
      source,
      hostEnv,
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    if (isNextDev) {
      test('is skipped', () => {})
      return
    }

    test('reuses the app shell across different param values so navigation to an unprefetched route is instant', async ({
      browser,
    }) => {
      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      // Reveal the LinkAccordion for /posts/1. This caches the App Shell
      // for the route — the param-independent content of the page that's
      // reusable for any /posts/[id].
      // The route reads request data, so it uses a runtime shell.
      await act(async () => {
        await (await element(browser, 'input[data-link-accordion="/posts/1"]')).click()
      }, [
        { includes: 'App shell for posts', kind: 'runtime' },
        { includes: 'param-value', block: 'reject' }, // Only a shell, no URL data.
      ])

      await act(async () => {
        // Click the link to /posts/124. This link is rendered with
        // prefetch={false}, so it was never prefetched. The cached App
        // Shell should render immediately, before any navigation response
        // arrives.
        await (await element(browser, 'a[href="/posts/124"]')).click()

        // While the navigation response is blocked (we're still in the
        // `act` block), the cached App Shell should already be visible.
        await expect(await element(browser, '#shell')).toHaveText('App shell for posts')
        // Session data (cookies) can be accessed in the shell.
        await expect(await element(browser, '#cookie-value')).toHaveText('Cookie: none')
      })

      // After the outer act unblocks the navigation, params resolve and the
      // dynamic content streams in.
      await expect(await element(browser, '#param-value')).toHaveText('Post 124')
      await expect(await element(browser, '#dynamic-content')).toHaveText('Post body for 124')
    })

    test('can navigate without extra requests if a runtime app shell is complete', async ({
      browser,
    }) => {
      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      // Reveal the link and fetch the shell. The route uses cookies, so this will be
      // a runtime shell.
      await act(async () => {
        await (
          await element(browser, 'input[data-link-accordion="/runtime-shell-complete"]')
        ).click()
      }, [{ includes: 'Cookie: none', kind: 'runtime' }])

      // Navigate. The shell is complete, so this shouldn't require fetching anything else.
      await act(async () => {
        await (await element(browser, 'a[href="/runtime-shell-complete"]')).click()
      }, 'no-requests')

      await expect(await element(browser, '#cookie-value')).toHaveText('Cookie: none')
    })

    test('reuses a runtime App Shell across params without firing a per-link prefetch', async ({
      browser,
    }) => {
      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      // Reveal /posts/1 (default/auto prefetch). Unlike /partial (covered by the next test), this route
      // reads cookies, so it deopts to a runtime shell prefetch.
      await act(async () => {
        await (await element(browser, 'input[data-link-accordion="/posts/1"]')).click()
      }, [
        { includes: 'App shell for posts', kind: 'runtime' },
        { includes: 'param-value', block: 'reject' }, // Only a shell, no URL data.
      ])

      // Reveal /posts/2 — a different param that shares the same App Shell.
      // The shell is already cached and is not re-fetched.
      await act(async () => {
        await (await element(browser, 'input[data-link-accordion="/posts/2"]')).click()
      }, 'no-requests')

      await act(async () => {
        // Click the link to /posts/2. The cached App
        // Shell should render immediately, before any navigation response
        // arrives.
        await (await element(browser, 'a[href="/posts/2"]')).click()

        // While the navigation response is blocked (we're still in the
        // `act` block), the cached App Shell should already be visible.
        await expect(await element(browser, '#shell')).toHaveText('App shell for posts')
        // Session data (cookies) can be accessed in the shell.
        await expect(await element(browser, '#cookie-value')).toHaveText('Cookie: none')
      })

      // After the outer act unblocks the navigation, params resolve and the
      // dynamic content streams in.
      await expect(await element(browser, '#param-value')).toHaveText('Post 2')
      await expect(await element(browser, '#dynamic-content')).toHaveText('Post body for 2')
    })

    test('skips the per-link Speculative prefetch for a link without prefetch={true}', async ({
      browser,
    }) => {
      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      // Reveal /partial/1. /partial/[id] is fully static and opts into Partial
      // Prefetching, so this prefetches the shared app shell ("Partial app
      // shell"). We assert on the shell text — not the page content. (A fully
      // static prerender can't be truncated, so this response also happens to
      // carry "Partial post 1", but that's incidental to how static prerenders
      // work, not part of the App Shells model, so we don't assert on it.)
      await act(
        async () => {
          await (await element(browser, 'input[data-link-accordion="/partial/1"]')).click()
        },
        { includes: 'Partial app shell', kind: 'static' }
      )

      // Reveal /partial/2 — a different param that shares the same app shell. The
      // shell is already cached and the per-link Speculative prefetch is skipped,
      // so this fires NO requests at all. This is the clearest signal that the
      // Speculative phase was skipped: a subsequent link to the same route needs
      // nothing from the server.
      await act(async () => {
        await (await element(browser, 'input[data-link-accordion="/partial/2"]')).click()
      }, 'no-requests')
    })

    test('does NOT skip the Speculative prefetch for a link with prefetch={true}', async ({
      browser,
    }) => {
      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      // Reveal /partial/1 (default). This primes the shared shell.
      await act(async () => {
        await (await element(browser, 'input[data-link-accordion="/partial/1"]')).click()
      })

      // Reveal /partial/3 — a different param, but this link is prefetch={true}
      // (a Full prefetch). prefetch={true} always prefetches the route's segments,
      // bypassing the App Shells skip. The shell is already cached, so the only
      // request is the Speculative prefetch for param 3, carrying its content
      // ("Partial post 3").
      await act(
        async () => {
          await (await element(browser, 'input[data-link-accordion="/partial/3"]')).click()
        },
        { includes: 'Partial post 3' }
      )
    })

    test('extracts the App Shell from a fully-static prerender response', async ({ browser }) => {
      // The /static-posts/[id] route is fully static: all params are known via
      // `generateStaticParams` and the page accesses no other dynamic data, so
      // each URL is prerendered at build time. When the client prefetches one
      // URL, it receives the full prerender; the client extracts the shell
      // prefix (using the byte offset in the response) and caches it at the
      // Fallback vary path, so that navigations to OTHER URLs in the same
      // route still get an instant shell before the per-URL content arrives.
      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      // Reveal the LinkAccordion for /static-posts/1. The route is fully static,
      // so there's no need for a runtime shell -- the static per-segment prefetch returns the
      // full page content from which we can extract a static app shell.
      await act(async () => {
        await (await element(browser, 'input[data-link-accordion="/static-posts/1"]')).click()
      }, [{ includes: 'App shell for static posts', kind: 'static' }])

      // Click the link to /static-posts/124 — a different param than what
      // was prefetched, rendered with prefetch={false}. The cached App
      // Shell should render immediately, before the per-URL navigation
      // response arrives.
      await act(async () => {
        await (await element(browser, 'a[href="/static-posts/124"]')).click()

        // While the navigation response is blocked (we're still in the
        // `act` block), the cached App Shell should already be visible.
        await expect(await element(browser, '#static-shell')).toHaveText(
          'App shell for static posts'
        )
      })

      // After the outer act unblocks the navigation, the per-URL content
      // streams in.
      await expect(await element(browser, '#static-content')).toHaveText('Static post 124')
    })

    test('excludes cached content with a short stale time from a runtime App Shell', async ({
      browser,
    }) => {
      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      // Reveal the LinkAccordion for /short-stale/1. This caches the App Shell
      // for the route. The page renders two cached components: one with a stale
      // time of 5 minutes (the App Shell threshold), which is included in the
      // shell, and one with a stale time of 60 seconds, which is excluded from
      // the shell so the shell can be reused on the client for longer than the
      // content's stale time.
      await act(async () => {
        await (await element(browser, 'input[data-link-accordion="/short-stale/1"]')).click()
      }, [
        // The route deliberately accesses cookies to force using a runtime shell.
        // Note that the short-stale cache is omitted from both static and runtime shells,
        // and thus is not counted as a runtime access.
        { includes: 'App shell for short-stale', kind: 'runtime' },
      ])

      await act(async () => {
        // Click the link to /short-stale/124. This link is rendered with
        // prefetch={false}, so it was never prefetched. The cached App Shell
        // should render immediately, before any navigation response arrives.
        await (await element(browser, 'a[href="/short-stale/124"]')).click()

        // While the navigation response is blocked (we're still in the `act`
        // block), the cached App Shell should already be visible, including
        // the long-lived cached content.
        await expect(await element(browser, '#shell')).toHaveText('App shell for short-stale')
        await expect(await element(browser, '#long-stale-content')).toHaveText(
          'Long-lived cached content'
        )
        // The short-lived cached content is NOT part of the App Shell — only
        // its loading fallback is.
        expect(await browser.locator('#short-stale-content').count()).toBe(0)
        await expect(await element(browser, '#short-stale-loading')).toHaveText(
          'Loading short-lived content...'
        )
      })

      // After the outer act unblocks the navigation, the short-lived cached
      // content streams in with the navigation response, along with the
      // dynamic content.
      await expect(await element(browser, '#short-stale-content')).toHaveText(
        'Short-lived cached content'
      )
      await expect(await element(browser, '#dynamic-content')).toHaveText('Post body for 124')
    })

    test('excludes cached content with a short stale time from a static App Shell', async ({
      browser,
    }) => {
      // The /static-short-stale/[id] route is fully static and prerendered at
      // build time. The short-lived cached content is part of the static
      // prerender, but it resolves in the post-shell stage, so it's excluded
      // from the App Shell prefix that the client extracts from the prerender
      // response and reuses across URLs.
      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      // Reveal the LinkAccordion for /static-short-stale/1. Like the
      // static-posts route, it's fully static and opts into Partial Prefetching,
      // so a single per-segment static prefetch fires, carrying the shell prefix
      // that the client extracts and caches at the Fallback vary path.
      await act(async () => {
        await (await element(browser, 'input[data-link-accordion="/static-short-stale/1"]')).click()
      }, [{ includes: 'App shell for static short-stale posts', kind: 'static' }])

      await act(async () => {
        // Click the link to /static-short-stale/124 — a different param than
        // what was prefetched, rendered with prefetch={false}. The cached App
        // Shell should render immediately, before the per-URL navigation
        // response arrives.
        await (await element(browser, 'a[href="/static-short-stale/124"]')).click()

        // While the navigation response is blocked (we're still in the `act`
        // block), the cached App Shell should already be visible, including
        // the long-lived cached content.
        await expect(await element(browser, '#static-shell')).toHaveText(
          'App shell for static short-stale posts'
        )
        await expect(await element(browser, '#static-long-stale-content')).toHaveText(
          'Long-lived cached content'
        )
        // The short-lived cached content is NOT part of the App Shell — only
        // its loading fallback is.
        expect(await browser.locator('#static-short-stale-content').count()).toBe(0)
        await expect(await element(browser, '#static-short-stale-loading')).toHaveText(
          'Loading short-lived content...'
        )
      })

      // After the outer act unblocks the navigation, the short-lived cached
      // content streams in with the navigation response, along with the
      // per-URL content.
      await expect(await element(browser, '#static-short-stale-content')).toHaveText(
        'Short-lived cached content'
      )
      await expect(await element(browser, '#static-content')).toHaveText('Static post 124')
    })

    test.describe('navigation()', () => {
      test('excludes navigation() from a static App Shell', async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal the LinkAccordion for /static-navigation/1. This caches the App Shell
        // for the route. The page renders a component that uses navigation(),
        // which should be excluded from the shell.
        await act(async () => {
          await (
            await element(browser, 'input[data-link-accordion="/static-navigation/1"]')
          ).click()
        }, [{ includes: 'App shell for navigation', kind: 'static' }])

        await act(async () => {
          // Click the link to /static-navigation/2. This link is rendered with
          // prefetch={false}, so it was never prefetched. The cached App Shell
          // should render immediately, before any navigation response arrives.
          await (await element(browser, 'a[href="/static-navigation/2"]')).click()

          // While the navigation response is blocked (we're still in the `act`
          // block), the cached App Shell should already be visible.
          await expect(await element(browser, '#shell')).toHaveText('App shell for navigation')
          // The navigation-gated content is NOT part of the App Shell, only its fallback.
          expect(await browser.locator('#navigation-content').count()).toBe(0)
          await expect(await element(browser, '#navigation-loading')).toHaveText(
            'Loading navigation...'
          )
        })

        // After the outer act unblocks the navigation, the navigation-gated
        // content streams in with the navigation response, along with the
        // dynamic content.
        await expect(await element(browser, '#navigation-content')).toHaveText('Navigation content')
        await expect(await element(browser, '#dynamic-content')).toHaveText('Post body for 2')
      })

      test('excludes navigation() from a runtime App Shell', async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal the LinkAccordion for /runtime-navigation/1. This caches the App Shell
        // for the route. The page renders a component that uses navigation(),
        // which should be excluded from the runtime shell.
        await act(async () => {
          await (
            await element(browser, 'input[data-link-accordion="/runtime-navigation/1"]')
          ).click()
        }, [
          { includes: 'App shell for navigation', kind: 'runtime' },
          { includes: 'param-value', block: 'reject' }, // Only a shell, no URL data.
        ])

        await act(async () => {
          // Click the link to /runtime-navigation/2. This link is rendered with
          // prefetch={false}, so it was never prefetched. The cached App Shell
          // should render immediately, before any navigation response arrives.
          await (await element(browser, 'a[href="/runtime-navigation/2"]')).click()

          // While the navigation response is blocked (we're still in the `act`
          // block), the cached App Shell should already be visible.
          await expect(await element(browser, '#shell')).toHaveText('App shell for navigation')
          // The navigation-gated content is NOT part of the App Shell, only its fallback.
          expect(await browser.locator('#navigation-content').count()).toBe(0)
          await expect(await element(browser, '#navigation-loading')).toHaveText(
            'Loading navigation...'
          )
        })

        // After the outer act unblocks the navigation, the navigation-gated
        // content streams in with the navigation response, along with the
        // dynamic content.
        await expect(await element(browser, '#navigation-content')).toHaveText('Navigation content')
        await expect(await element(browser, '#dynamic-content')).toHaveText('Post body for 2')
      })

      test('includes navigation() in a static prefetch', async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal the LinkAccordion for /static-navigation/1,
        // Triggering a static prefetch request.
        await act(async () => {
          await (
            await element(browser, 'input[data-link-accordion="/static-navigation/1"]')
          ).click()
        }, [{ includes: 'App shell for navigation', kind: 'static' }])

        await act(async () => {
          // Navigate to the prefetched route.
          await (await element(browser, 'a[href="/static-navigation/1"]')).click()

          // While the navigation response is blocked (we're still in the `act`
          // block), the prefetched content should already be visible.

          // Param-dependent content is visible because the params are static.
          await expect(await element(browser, '#param-value')).toHaveText('Post 1')
          // The navigation-gated content is included.
          expect(await browser.locator('#navigation-loading').count()).toBe(0)
          await expect(await element(browser, '#navigation-content')).toHaveText(
            'Navigation content'
          )
          // Dynamic content is not included.
          expect(await browser.locator('#dynamic-content').count()).toBe(0)
          await expect(await element(browser, '#dynamic-loading')).toHaveText(
            'Loading dynamic content...'
          )
        })

        await expect(await element(browser, '#navigation-content')).toHaveText('Navigation content')
        // After the outer act unblocks the navigation, the dynamic content streams in.
        await expect(await element(browser, '#dynamic-content')).toHaveText('Post body for 1')
      })

      test('excludes navigation() from a speculative runtime prefetch', async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal the LinkAccordion for /runtime-navigation/speculative-1,
        // Triggering a shell request and then a speculative prefetch request.
        // The page renders a component that uses navigation(),
        // which should be excluded from both.
        await act(async () => {
          await (
            await element(browser, 'input[data-link-accordion="/runtime-navigation/speculative-1"]')
          ).click()
        }, [
          // Two runtime responses carry the shell text, in order: the Shell
          // phase's runtime App Shell request, then the Speculative phase's
          // batched per-link runtime prefetch. The route reads request data,
          // so its static-attempt hint is unset and the prefetch deopts to
          // runtime requests — the runtime-completeness contract of Partial
          // Prefetching routes.
          { includes: 'App shell for navigation', kind: 'runtime' }, // Shell
          { includes: 'Post speculative-1', kind: 'runtime' }, // Speculative
        ])

        await act(async () => {
          // Navigate to the prefetched route.
          await (await element(browser, 'a[href="/runtime-navigation/speculative-1"]')).click()

          // While the navigation response is blocked (we're still in the `act`
          // block), the prefetched content should already be visible.

          // Param-dependent content is visible because we used a speculative prefetch.
          await expect(await element(browser, '#param-value')).toHaveText('Post speculative-1')
          // The navigation-gated content is not included.
          expect(await browser.locator('#navigation-content').count()).toBe(0)
          await expect(await element(browser, '#navigation-loading')).toHaveText(
            'Loading navigation...'
          )
          // Dynamic content is not included.
          expect(await browser.locator('#dynamic-content').count()).toBe(0)
          await expect(await element(browser, '#dynamic-loading')).toHaveText(
            'Loading dynamic content...'
          )
        })

        // After the outer act unblocks the navigation, the navigation-gated
        // content streams in with the navigation response, along with the
        // dynamic content.
        await expect(await element(browser, '#navigation-content')).toHaveText('Navigation content')
        await expect(await element(browser, '#dynamic-content')).toHaveText(
          'Post body for speculative-1'
        )
      })

      test('includes navigation() in a runtime prefetch of the navigation stage', async ({
        browser,
      }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal the LinkAccordion for /runtime-navigation/speculative-2. The
        // link asks for the navigation stage, so after the shell request, the
        // runtime prefetch includes the navigation-gated content.
        await act(async () => {
          await (
            await element(browser, 'input[data-link-accordion="/runtime-navigation/speculative-2"]')
          ).click()
        }, [
          { includes: 'App shell for navigation', kind: 'runtime' }, // Shell
          { includes: 'Navigation content', kind: 'runtime' }, // Speculative
          // Dynamic content is never prefetched.
          { includes: 'Post body for speculative-2', block: 'reject' },
        ])

        await act(async () => {
          // Navigate to the prefetched route.
          await (await element(browser, 'a[href="/runtime-navigation/speculative-2"]')).click()

          // While the navigation response is blocked (we're still in the `act`
          // block), the prefetched content should already be visible.
          await expect(await element(browser, '#param-value')).toHaveText('Post speculative-2')
          // The navigation-gated content is included.
          expect(await browser.locator('#navigation-loading').count()).toBe(0)
          await expect(await element(browser, '#navigation-content')).toHaveText(
            'Navigation content'
          )
          // Dynamic content is not included.
          expect(await browser.locator('#dynamic-content').count()).toBe(0)
          await expect(await element(browser, '#dynamic-loading')).toHaveText(
            'Loading dynamic content...'
          )
        })

        // After the outer act unblocks the navigation, the dynamic content
        // streams in.
        await expect(await element(browser, '#dynamic-content')).toHaveText(
          'Post body for speculative-2'
        )
      })
    })

    test.describe('router.prefetch()', () => {
      test('includes navigation() when called with kind "navigation"', async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Prefetch /runtime-navigation/speculative-3 with kind "navigation".
        // Like a prefetch="navigation" link, after the shell request, the
        // runtime prefetch includes the navigation-gated content.
        await act(async () => {
          await (
            await element(
              browser,
              'button[data-prefetch-navigation="/runtime-navigation/speculative-3"]'
            )
          ).click()
        }, [
          { includes: 'App shell for navigation', kind: 'runtime' }, // Shell
          { includes: 'Navigation content', kind: 'runtime' }, // Speculative
          // Dynamic content is never prefetched.
          { includes: 'Post body for speculative-3', block: 'reject' },
        ])

        await act(async () => {
          await (await element(browser, 'a[href="/runtime-navigation/speculative-3"]')).click()

          // While the navigation response is blocked, the prefetched content
          // should already be visible, including the navigation-gated content.
          await expect(await element(browser, '#param-value')).toHaveText('Post speculative-3')
          expect(await browser.locator('#navigation-loading').count()).toBe(0)
          await expect(await element(browser, '#navigation-content')).toHaveText(
            'Navigation content'
          )
          expect(await browser.locator('#dynamic-content').count()).toBe(0)
        })

        await expect(await element(browser, '#dynamic-content')).toHaveText(
          'Post body for speculative-3'
        )
      })
    })

    test.describe('prefetch()', () => {
      test('excludes prefetch() from a static App Shell', async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Caches the App Shell for /static-prefetch/[id].
        await act(async () => {
          await (await element(browser, 'input[data-link-accordion="/static-prefetch/1"]')).click()
        }, [{ includes: 'App shell for prefetch', kind: 'static' }])

        await act(async () => {
          // /static-prefetch/2 was never prefetched, so the router falls back to
          // the cached App Shell.
          await (await element(browser, 'a[href="/static-prefetch/2"]')).click()

          await expect(await element(browser, '#shell')).toHaveText('App shell for prefetch')
          // prefetch()-gated content is not part of the App Shell.
          expect(await browser.locator('#prefetch-content').count()).toBe(0)
          await expect(await element(browser, '#prefetch-loading')).toHaveText(
            'Loading prefetch...'
          )
        })

        await expect(await element(browser, '#prefetch-content')).toHaveText('Prefetch content')
        await expect(await element(browser, '#dynamic-content')).toHaveText('Post body for 2')
      })

      test('excludes prefetch() from a runtime App Shell', async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Caches the App Shell for /runtime-prefetch/[id]. The route reads
        // request data, so its static-attempt hint is unset and the prefetch
        // deopts to a runtime shell.
        await act(async () => {
          await (await element(browser, 'input[data-link-accordion="/runtime-prefetch/1"]')).click()
        }, [
          { includes: 'App shell for prefetch', kind: 'runtime' },
          { includes: 'param-value', block: 'reject' }, // Only a shell, no URL data.
        ])

        await act(async () => {
          // /runtime-prefetch/2 was never prefetched, so the router falls back to
          // the cached App Shell.
          await (await element(browser, 'a[href="/runtime-prefetch/2"]')).click()

          await expect(await element(browser, '#shell')).toHaveText('App shell for prefetch')
          // prefetch()-gated content is not part of the App Shell.
          expect(await browser.locator('#prefetch-content').count()).toBe(0)
          await expect(await element(browser, '#prefetch-loading')).toHaveText(
            'Loading prefetch...'
          )
        })

        await expect(await element(browser, '#prefetch-content')).toHaveText('Prefetch content')
        await expect(await element(browser, '#dynamic-content')).toHaveText('Post body for 2')
      })

      test('includes prefetch() in a static prefetch', async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        await act(async () => {
          await (await element(browser, 'input[data-link-accordion="/static-prefetch/1"]')).click()
        }, [{ includes: 'App shell for prefetch', kind: 'static' }])

        await act(async () => {
          // Navigate to the prefetched route.
          await (await element(browser, 'a[href="/static-prefetch/1"]')).click()

          await expect(await element(browser, '#param-value')).toHaveText('Post 1')
          // prefetch()-gated content resolves in a static prefetch.
          expect(await browser.locator('#prefetch-loading').count()).toBe(0)
          await expect(await element(browser, '#prefetch-content')).toHaveText('Prefetch content')
          // Dynamic content is not included.
          expect(await browser.locator('#dynamic-content').count()).toBe(0)
          await expect(await element(browser, '#dynamic-loading')).toHaveText(
            'Loading dynamic content...'
          )
        })

        await expect(await element(browser, '#dynamic-content')).toHaveText('Post body for 1')
      })

      test('includes prefetch() in a speculative runtime prefetch', async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // The Shell phase's runtime App Shell request, then the Speculative
        // phase's per-link runtime prefetch (the link opts in with
        // `prefetch={true}`).
        await act(async () => {
          await (
            await element(browser, 'input[data-link-accordion="/runtime-prefetch/speculative-1"]')
          ).click()
        }, [
          { includes: 'App shell for prefetch', kind: 'runtime' }, // Shell
          { includes: 'Post speculative-1', kind: 'runtime' }, // Speculative
        ])

        await act(async () => {
          // Navigate to the prefetched route.
          await (await element(browser, 'a[href="/runtime-prefetch/speculative-1"]')).click()

          await expect(await element(browser, '#param-value')).toHaveText('Post speculative-1')
          // Unlike navigation(), prefetch() resolves in a speculative runtime
          // prefetch.
          expect(await browser.locator('#prefetch-loading').count()).toBe(0)
          await expect(await element(browser, '#prefetch-content')).toHaveText('Prefetch content')
          // Dynamic content is not included.
          expect(await browser.locator('#dynamic-content').count()).toBe(0)
          await expect(await element(browser, '#dynamic-loading')).toHaveText(
            'Loading dynamic content...'
          )
        })

        await expect(await element(browser, '#dynamic-content')).toHaveText(
          'Post body for speculative-1'
        )
      })
    })

    test.describe('root params', () => {
      test('includes root params in a runtime App Shell', async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/with-root-param/en', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal the LinkAccordion for /with-root-param/en/posts/1. This caches the App Shell
        // for the route — the param-independent content of the page that's
        // reusable for any /with-root-param/en/posts/[id]. The link uses the default (auto)
        // prefetch, so under App Shells it prefetches only the shared shell;
        // the per-link Speculative prefetch is skipped.
        await act(async () => {
          await (
            await element(browser, 'input[data-link-accordion="/with-root-param/en/posts/1"]')
          ).click()
        }, [
          // The route reads request data, so its static-attempt hint is unset and the prefetch
          // deopts to a runtime request.
          {
            includes: 'App shell for posts with root param: en',
            kind: 'runtime',
          },
          { includes: 'param-value', block: 'reject' }, // Only a shell, no URL data.
        ])

        await act(async () => {
          // Click the link to /with-root-param/en/posts/124. This link is rendered with
          // prefetch={false}, so it was never prefetched. The cached App
          // Shell should render immediately, before any navigation response
          // arrives.
          await (await element(browser, 'a[href="/with-root-param/en/posts/124"]')).click()

          // While the navigation response is blocked (we're still in the
          // `act` block), the cached App Shell should already be visible.
          await expect(await element(browser, '#shell')).toHaveText(
            'App shell for posts with root param: en'
          )
          // Session data (cookies) can be accessed in the shell.
          await expect(await element(browser, '#cookie-value')).toHaveText('Cookie: none')
        })

        // After the outer act unblocks the navigation, params resolve and the
        // dynamic content streams in.
        await expect(await element(browser, '#param-value')).toHaveText('Post 124')
        await expect(await element(browser, '#dynamic-content')).toHaveText(
          'Post body for 124 with root param: en'
        )
      })

      test('includes root params in a static App Shell', async ({ browser }) => {
        // The /with-root-param/en/static-posts/[id] route is fully static: all params are known via
        // `generateStaticParams` and the page accesses no other dynamic data, so
        // each URL is prerendered at build time. When the client prefetches one
        // URL, it receives the full prerender; the client extracts the shell
        // prefix (using the byte offset in the response) and caches it at the
        // Fallback vary path, so that navigations to OTHER URLs in the same
        // route still get an instant shell before the per-URL content arrives.
        let page!: LivePage
        await openPage(browser, next, '/with-root-param/en', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal the LinkAccordion for /with-root-param/en/static-posts/1. The
        // route is fully static and opts into Partial Prefetching, so a single
        // per-segment static prefetch fires, carrying the resolved page content
        // plus the shell prefix above the params boundary (which the client
        // extracts and caches at the Fallback vary path).
        await act(async () => {
          await (
            await element(
              browser,
              'input[data-link-accordion="/with-root-param/en/static-posts/1"]'
            )
          ).click()
        }, [
          {
            includes: 'App shell for static posts with root param: en',
            kind: 'static',
          },
        ])

        // Click the link to /with-root-param/en/static-posts/124 — a different param than what
        // was prefetched, rendered with prefetch={false}. The cached App
        // Shell should render immediately, before the per-URL navigation
        // response arrives.
        await act(async () => {
          await (await element(browser, 'a[href="/with-root-param/en/static-posts/124"]')).click()

          // While the navigation response is blocked (we're still in the
          // `act` block), the cached App Shell should already be visible.
          await expect(await element(browser, '#static-shell')).toHaveText(
            'App shell for static posts with root param: en'
          )
        })

        // After the outer act unblocks the navigation, the per-URL content
        // streams in.
        await expect(await element(browser, '#static-content')).toHaveText(
          'Static post 124 with root param: en'
        )
      })

      test('includes root params in a runtime App Shell when accessed via params object', async ({
        browser,
      }) => {
        let page!: LivePage
        await openPage(browser, next, '/with-root-param/en', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal the LinkAccordion for
        // /with-root-param/en/root-param-via-params/with-session-data. This page
        // reads the root param via the `params` object (not next/root-params) and
        // reads request-time data (cookies), so its App Shell is a runtime shell.
        // The root param is available when the shell is prerendered, so it's
        // captured in the cached shell.
        await act(async () => {
          await (
            await element(
              browser,
              'input[data-link-accordion="/with-root-param/en/root-param-via-params/with-session-data"]'
            )
          ).click()
        }, [
          // The page reads cookies, so the hint is unset and the prefetch deopts to a runtime request.
          { includes: 'App shell for page with root param: en', kind: 'runtime' },
          { includes: 'param-value', block: 'reject' }, // Only a shell, no URL data.
        ])

        await act(async () => {
          // Navigate by clicking the link we just revealed. Only the App Shell
          // was prefetched (not the per-URL content), and `act` blocks the
          // navigation response, so the cached App Shell — which captured the
          // root param — should render immediately, before the navigation
          // response arrives.
          await (
            await element(
              browser,
              'a[href="/with-root-param/en/root-param-via-params/with-session-data"]'
            )
          ).click()

          // While the navigation response is blocked (we're still in the
          // `act` block), the cached App Shell should already be visible, with
          // the root param included.
          await expect(await element(browser, '#shell')).toHaveText(
            'App shell for page with root param: en'
          )
          // Session data (cookies) can be accessed in the shell.
          await expect(await element(browser, '#cookie-value')).toHaveText('Cookie: none')
        })

        // After the outer act unblocks the navigation, the dynamic content
        // streams in.
        await expect(await element(browser, '#dynamic-content')).toHaveText('Dynamic content')
      })

      test('includes root params in an App Shell when accessed via params object', async ({
        browser,
      }) => {
        let page!: LivePage
        await openPage(browser, next, '/with-root-param/en', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal the LinkAccordion for
        // /with-root-param/en/root-param-via-params/without-session-data. This
        // page reads the root param via the `params` object (not next/root-params)
        // and reads no request-time data in the shell, so its App Shell depends
        // only on the root param, which is captured in the cached shell.
        await act(
          async () => {
            await (
              await element(
                browser,
                'input[data-link-accordion="/with-root-param/en/root-param-via-params/without-session-data"]'
              )
            ).click()
          },
          { includes: 'App shell for page with root param: en', kind: 'static' }
        )

        await act(async () => {
          // Navigate by clicking the link we just revealed. Only the App Shell
          // was prefetched (not the per-URL content), and `act` blocks the
          // navigation response, so the cached App Shell — which captured the
          // root param — should render immediately, before the navigation
          // response arrives.
          await (
            await element(
              browser,
              'a[href="/with-root-param/en/root-param-via-params/without-session-data"]'
            )
          ).click()

          // While the navigation response is blocked (we're still in the
          // `act` block), the cached App Shell should already be visible, with
          // the root param included.
          await expect(await element(browser, '#shell')).toHaveText(
            'App shell for page with root param: en'
          )
        })

        // After the outer act unblocks the navigation, the dynamic content
        // streams in.
        await expect(await element(browser, '#dynamic-content')).toHaveText('Dynamic content')
      })

      test('uses separate runtime App Shells for links with different root params', async ({
        browser,
      }) => {
        let page!: LivePage
        await openPage(browser, next, '/with-root-param/en', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal the LinkAccordion for /with-root-param/en/posts/1. This caches the App Shell
        // for the route — the param-independent content of the page that's
        // reusable for any /with-root-param/en/posts/[id]. The link uses the default (auto)
        // prefetch, so under App Shells it prefetches only the shared shell;
        // the per-link Speculative prefetch is skipped.
        await act(async () => {
          await (
            await element(browser, 'input[data-link-accordion="/with-root-param/en/posts/1"]')
          ).click()
        }, [
          // The route reads request data, so its static-attempt hint is unset
          // and the prefetch deopts to a runtime request.
          {
            includes: 'App shell for posts with root param: en',
            kind: 'runtime',
          },
          { includes: 'param-value', block: 'reject' }, // Only a shell, no URL data.
        ])

        await act(async () => {
          const startingUrl = await browser.url()

          // Click the link to /with-root-param/pl/posts/126. This link is rendered with
          // prefetch={false}, so it was never prefetched.
          // It uses a different root param value ("pl", not "en"), so we shouldn't use
          // the App Shell we got from the link we revealed, and the navigation should block.
          await (await element(browser, 'a[href="/with-root-param/pl/posts/126"]')).click()

          // Wait for the router to actually start the navigation.
          // This will be observable by a pending indicator on the link.
          await element(browser, 'a[href="/with-root-param/pl/posts/126"] [data-pending]')

          // We're blocked, so the url should stay unchanged
          // and the cached App Shell should not be visible.
          expect(await browser.url()).toEqual(startingUrl)
          expect(await browser.locator('#shell').count()).toBe(0)
        })

        // After the outer act unblocks the navigation, params resolve and the
        // dynamic content streams in.
        await expect(await element(browser, '#param-value')).toHaveText('Post 126')
        await expect(await element(browser, '#dynamic-content')).toHaveText(
          'Post body for 126 with root param: pl'
        )

        // Go back to the home page, then repeat the "prefetch post / navigate to
        // an unprefetched post that shares its shell" flow (from the "includes
        // root params" tests) with a THIRD root param ("fr"). This proves the
        // freshly prefetched "fr" shell is actually used — not the earlier "en"
        // shell.
        await browser.back()

        await act(async () => {
          await (
            await element(browser, 'input[data-link-accordion="/with-root-param/fr/posts/1"]')
          ).click()
        }, [
          // The route reads request data, so its static-attempt hint is unset
          // and the prefetch deopts to a runtime request.
          {
            includes: 'App shell for posts with root param: fr',
            kind: 'runtime',
          },
          { includes: 'param-value', block: 'reject' }, // Only a shell, no URL data.
        ])

        await act(async () => {
          // Navigate to an unprefetched post that shares the "fr" shell. The
          // cached "fr" shell (not "en") should render immediately, before the
          // navigation response arrives.
          await (await element(browser, 'a[href="/with-root-param/fr/posts/124"]')).click()

          await expect(await element(browser, '#shell')).toHaveText(
            'App shell for posts with root param: fr'
          )
          await expect(await element(browser, '#cookie-value')).toHaveText('Cookie: none')
        })

        await expect(await element(browser, '#param-value')).toHaveText('Post 124')
        await expect(await element(browser, '#dynamic-content')).toHaveText(
          'Post body for 124 with root param: fr'
        )
      })

      test('uses separate static App Shells for links with different root params', async ({
        browser,
      }) => {
        let page!: LivePage
        await openPage(browser, next, '/with-root-param/en', {
          beforePageLoad(p) {
            page = p
          },
        })
        let act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal the LinkAccordion for /with-root-param/en/static-posts/1. The
        // route is fully static and opts into Partial Prefetching, so a single
        // per-segment static prefetch fires, carrying the resolved page content
        // plus the shell prefix above the params boundary (which the client
        // extracts and caches at the Fallback vary path).
        const prefetchEnglishShell = () =>
          act(async () => {
            await (
              await element(
                browser,
                'input[data-link-accordion="/with-root-param/en/static-posts/1"]'
              )
            ).click()
          }, [
            {
              includes: 'App shell for static posts with root param: en',
              kind: 'static',
            },
          ])

        await prefetchEnglishShell()

        await act(async () => {
          const startingUrl = await browser.url()

          // Click the link to /with-root-param/pl/static-posts/125. This link is rendered with
          // prefetch={false}, so it was never prefetched.
          // It uses a different root param value ("pl", not "en"), so we shouldn't use
          // the App Shell we got from the link we revealed, and the navigation should block.
          await (await element(browser, 'a[href="/with-root-param/pl/static-posts/125"]')).click()

          // Make sure the router actually started the navigation.
          // This will be observable by a pending indicator on the link.
          await element(browser, 'a[href="/with-root-param/pl/static-posts/125"] [data-pending]')

          // We're blocked, so the url should stay unchanged
          // and the cached App Shell should not be visible.
          expect(await browser.url()).toEqual(startingUrl)
          expect(await browser.locator('#static-shell').count()).toBe(0)
        })

        // After the outer act unblocks the navigation, the per-URL content
        // streams in.
        await expect(await element(browser, '#static-content')).toHaveText(
          'Static post 125 with root param: pl'
        )

        // The test loads a fresh home page to prevent BFCache from restoring
        // visible accordions and triggering uncontrolled prefetches. It primes
        // English again before French to keep both root-param entries in the
        // client cache.
        await openPage(browser, next, '/with-root-param/en', {
          waitHydration: false,
          beforePageLoad(p) {
            page = p
          },
        })
        act = createRouterAct(page, { includeAppShellRequests: true })

        const prefetchFrenchShell = async () => {
          await prefetchEnglishShell()
          await act(async () => {
            await (
              await element(
                browser,
                'input[data-link-accordion="/with-root-param/fr/static-posts/1"]'
              )
            ).click()
          }, [
            {
              includes: 'App shell for static posts with root param: fr',
              kind: 'static',
            },
          ])
        }

        if (process.env.NEXT_TEST_MODE === 'deploy') {
          // The test refreshes before each prefetch to clear the client's cached
          // fallback. Deploy can serve generic segments while ISR generates a
          // shell for unprerendered root params. Next start generates that shell
          // blockingly.
          //
          // TODO: Consolidate on-demand shell generation between next start and
          // deploy. Decide whether both modes should block on the root-specific
          // shell or initially serve fallback segments.
          await expect(async () => {
            await browser.reload()
            await prefetchFrenchShell()
          }).toPass({ timeout: 10_000, intervals: [1_000] })
        } else {
          await prefetchFrenchShell()
        }

        await act(async () => {
          // Navigate to an unprefetched post that shares the "fr" shell. The
          // cached "fr" shell (not "en") should render immediately, before the
          // navigation response arrives.
          await (await element(browser, 'a[href="/with-root-param/fr/static-posts/124"]')).click()

          await expect(await element(browser, '#static-shell')).toHaveText(
            'App shell for static posts with root param: fr'
          )
        })

        // After the outer act unblocks the navigation, the per-URL content
        // streams in.
        await expect(await element(browser, '#static-content')).toHaveText(
          'Static post 124 with root param: fr'
        )
      })
    })
  })
}
