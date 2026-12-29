// Ported from test/e2e/app-dir/segment-cache/cached-navigations/cached-navigations.test.ts
import { randomUUID } from 'node:crypto'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { expectGate, gate } from '../../../../../support/gate.ts'
import { livePage } from '../../../../../support/live-page.ts'
import { createNextApp, fileRef, isNextDev } from '../../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../../support/open.ts'
import { createRouterAct } from '../../../../../support/router-act.ts'
import { element } from '../../element.util.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('cached navigations', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/cached-navigations/cached-navigations.test.ts',
    setup: { files: fileRef('default') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('is skipped', () => {})
    return
  }

  test('serves a fully static page without any requests on the second navigation', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    const act = createRouterAct(livePage())

    // First navigation — full request, no prefetch
    await act(
      async () => {
        await (await element(browser, 'a[href="/fully-static"]')).click()
      },
      { includes: 'Cached content' }
    )
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')

    // Navigate back to home
    await browser.back()
    await expect(await element(browser, 'h1')).toHaveText('Home')

    // Second navigation — fully cached, should not issue any requests
    await act(async () => {
      await (await element(browser, 'a[href="/fully-static"]')).click()
    }, 'no-requests')
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')
  })

  test('caches segments when navigating to a known route without a prefetch', async ({
    browser,
  }) => {
    await openPage(browser, next, '/', {
      async beforePageLoad() {
        await browser.clock.install()
      },
    })
    const act = createRouterAct(livePage())

    // First navigation — seeds the route cache (stale after 5 min) and
    // segment cache from the embedded runtime prefetch.
    await act(
      async () => {
        await (await element(browser, 'a[href="/partially-static"]')).click()
      },
      { includes: 'Dynamic content' }
    )
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')

    // Navigate back to home
    await browser.back()
    await expect(await element(browser, 'h1')).toHaveText('Home')

    // Fast-forward past the segment cache stale time but under the route
    // cache stale time (5 min). Segment entries are now expired, but the
    // route is still known.
    await browser.clock.fastForward(130_000)

    // Second navigation — the route is known but all segment entries have
    // expired, so nothing is served from the cache. The response embeds a
    // fresh runtime prefetch, which is written into the segment cache.
    await act(
      async () => {
        await (await element(browser, 'a[href="/partially-static"]')).click()
      },
      { includes: 'Dynamic content' }
    )
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')

    // Navigate back to home again
    await browser.back()
    await expect(await element(browser, 'h1')).toHaveText('Home')

    // Third navigation — block the dynamic request to test whether cached
    // segments are available.
    await act(async () => {
      await act(
        async () => {
          await (await element(browser, 'a[href="/partially-static"]')).click()
        },
        {
          includes: 'Dynamic content',
          block: true,
        }
      )

      // The second navigation wrote into the segment cache, so the cached
      // content is visible while the dynamic request is pending.
      await expect(await element(browser, '#cached-content')).toContainText('Cached content')

      await expect(await element(browser, '#connection-boundary')).toHaveText(
        'Loading connection...'
      )
    })

    // After unblocking, all content should be visible
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')
  })

  test('includes static params in the embedded runtime prefetch', async ({ browser }) => {
    await openPage(browser, next, '/', {
      async beforePageLoad() {
        await browser.clock.install()
      },
    })
    const act = createRouterAct(livePage())

    // First navigation
    await act(
      async () => {
        await (await element(browser, 'a[href="/with-static-params/foo"]')).click()
      },
      { includes: 'Dynamic content' }
    )
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')
    await expect(await element(browser, '#params')).toContainText('Param: foo')

    // Navigate back
    await browser.back()
    await expect(await element(browser, 'h1')).toHaveText('Home')

    await browser.clock.fastForward(60_000)

    // Second navigation — the params are visible while the dynamic request
    // is blocked
    await act(async () => {
      await act(
        async () => {
          await (await element(browser, 'a[href="/with-static-params/foo"]')).click()
        },
        {
          includes: 'Dynamic content',
          block: true,
        }
      )

      await expect(await element(browser, '#cached-content')).toContainText('Cached content')
      await expect(await element(browser, '#params')).toContainText('Param: foo')
      // Dynamic content should show Suspense fallback
      await expect(await element(browser, '#connection-boundary')).toHaveText(
        'Loading connection...'
      )
    })

    // After unblocking, dynamic content should be visible
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')
  })

  test('includes fallback params in the embedded runtime prefetch', async ({ browser }) => {
    await openPage(browser, next, '/', {
      async beforePageLoad() {
        await browser.clock.install()
      },
    })
    const act = createRouterAct(livePage())

    // First navigation — "foo" is not in generateStaticParams, so it's a
    // fallback param
    await act(
      async () => {
        await (await element(browser, 'a[href="/partial-fallback-params/foo"]')).click()
      },
      { includes: 'Dynamic content' }
    )
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')
    await expect(await element(browser, '#params-boundary')).toContainText('Param: foo')

    // Navigate back
    await browser.back()
    await expect(await element(browser, 'h1')).toHaveText('Home')

    await browser.clock.fastForward(60_000)

    // Second navigation — the runtime prefetch rendered the param's value, so
    // it's visible while the dynamic request is blocked
    await act(async () => {
      await act(
        async () => {
          await (await element(browser, 'a[href="/partial-fallback-params/foo"]')).click()
        },
        {
          includes: 'Dynamic content',
          block: true,
        }
      )

      await expect(await element(browser, '#cached-content')).toContainText('Cached content')
      await expect(await element(browser, '#params-boundary')).toContainText('Param: foo')
      await expect(await element(browser, '#connection-boundary')).toHaveText(
        'Loading connection...'
      )
    })

    // After unblocking, all content should be visible
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')
  })

  test('caches params from a cold RSC navigation for repeated navigations', async ({ browser }) => {
    const top = 't2'
    const route = `/required-fallback-params/${top}/b1`
    const startDate = Date.now()
    await openPage(browser, next, `/fallback-params-hub/${top}/start`, {
      async beforePageLoad() {
        await browser.clock.install()
        await browser.clock.setFixedTime(startDate)
      },
    })
    const act = createRouterAct(livePage())

    await act(
      async () => {
        await (await element(browser, `input[data-link-accordion="${route}"]`)).click()
        await (await element(browser, `a[href="${route}"]`)).click()
      },
      { includes: 'Dynamic content' }
    )

    await expect(await element(browser, '#top')).toHaveText(`Top: ${top}`)
    await expect(await element(browser, '#bottom')).toHaveText('Bottom: b1')
    await expect(await element(browser, '#dynamic-content')).toHaveText('Dynamic content')

    for (const [index, step] of ['a', 'b'].entries()) {
      const hub = `/fallback-params-hub/${top}/${step}`
      await act(
        async () => {
          await (await element(browser, `input[data-link-accordion="${hub}"]`)).click()
          await (await element(browser, `a[href="${hub}"]`)).click()
        },
        { includes: `Fallback params hub ${step}` }
      )
      await expect(await element(browser, 'h1')).toHaveText(`Fallback params hub ${step}`)
      await browser.clock.setFixedTime(startDate + (index + 1) * 60_000)

      await act(async () => {
        await act(
          async () => {
            await (await element(browser, `input[data-link-accordion="${route}"]`)).click()
            await (await element(browser, `a[href="${route}"]`)).click()
          },
          { includes: 'Dynamic content', block: true }
        )

        await expect(await element(browser, '#top')).toHaveText(`Top: ${top}`)
        await expect(await element(browser, '#bottom')).toHaveText('Bottom: b1')
        await expect(await element(browser, '#connection-boundary')).toHaveText(
          'Loading connection...'
        )
      })

      await expect(await element(browser, '#top')).toHaveText(`Top: ${top}`)
      await expect(await element(browser, '#bottom')).toHaveText('Bottom: b1')
      await expect(await element(browser, '#dynamic-content')).toHaveText('Dynamic content')
    }

    // Another bottom value must not show b1's cached bottom.
    const hub = `/fallback-params-hub/${top}/a`
    const otherRoute = `/required-fallback-params/${top}/b2`
    // The layout's hub link was already revealed in the loop.
    await act(
      async () => {
        await (await element(browser, `a[href="${hub}"]`)).click()
      },
      { includes: 'Fallback params hub a' }
    )
    await act(async () => {
      await act(
        async () => {
          await (await element(browser, `input[data-link-accordion="${otherRoute}"]`)).click()
          await (await element(browser, `a[href="${otherRoute}"]`)).click()
        },
        { includes: 'Dynamic content', block: true }
      )

      await expect(await element(browser, '#top')).toHaveText(`Top: ${top}`)
      await expect(await element(browser, '#bottom-boundary')).toHaveText('Loading bottom...')
    })
  })

  // The legacy Vercel builder incorrectly prerenders params omitted from
  // generateStaticParams.
  test(
    'caches params from an initial HTML on-demand prerender for repeated navigations',
    { fail: expectGate('!deploy || adapter') },
    async ({ browser }) => {
      const top = 't3'
      const route = `/required-fallback-params/${top}/b1`
      if (await gate(next, 'vercel && adapter && onMiss')) {
        // The first request renders dynamically while the shell is prerendered
        // in the background. Hydrate from that shell to test the browser's
        // initial prerendered document and the cache it populates.
        await expect(async () => {
          const response = await fetch(next.url + route)
          expect(response.status).toBe(200)
          const [shell] = (await response.text()).split('<!-- PPR_BOUNDARY_SENTINEL -->')
          expect(cheerio.load(shell)('#top').text()).toBe(`Top: ${top}`)
        }).toPass({ timeout: 3_000 })
      }
      const startDate = Date.now()
      let initialDocument!: ReturnType<LivePage['waitForResponse']>
      await openPage(browser, next, route, {
        async beforePageLoad(page) {
          await browser.clock.install()
          await browser.clock.setFixedTime(startDate)
          initialDocument = page.waitForResponse((response) =>
            response.request().isNavigationRequest()
          )
        },
      })
      const act = createRouterAct(livePage())

      // Inspect the document that populated this browser's cache, not a separate
      // prefetch or a later request after the shell was cached.
      const response = await initialDocument
      expect(response.status()).toBe(200)
      const html = await response.text()
      const [shell, resume] = html.split('<!-- PPR_BOUNDARY_SENTINEL -->')
      expect(resume).toBeDefined()
      const $ = cheerio.load(shell)
      expect($('#top').text()).toBe(`Top: ${top}`)
      expect($('#bottom').length).toBe(0)
      expect($('#bottom-boundary').text()).toBe('Loading bottom...')
      expect($('#dynamic-content').length).toBe(0)
      expect($('#connection-boundary').text()).toBe('Loading connection...')
      expect(resume).toContain('id="bottom"')
      expect(resume).toContain('id="dynamic-content"')

      await expect(await element(browser, '#top')).toHaveText(`Top: ${top}`)
      await expect(await element(browser, '#bottom')).toHaveText('Bottom: b1')
      await expect(await element(browser, '#dynamic-content')).toHaveText('Dynamic content')

      for (const [index, step] of ['a', 'b'].entries()) {
        const hub = `/fallback-params-hub/${top}/${step}`
        await act(
          async () => {
            await (await element(browser, `input[data-link-accordion="${hub}"]`)).click()
            await (await element(browser, `a[href="${hub}"]`)).click()
          },
          { includes: `Fallback params hub ${step}` }
        )
        await expect(await element(browser, 'h1')).toHaveText(`Fallback params hub ${step}`)
        await browser.clock.setFixedTime(startDate + (index + 1) * 60_000)

        await act(async () => {
          await act(
            async () => {
              await (await element(browser, `input[data-link-accordion="${route}"]`)).click()
              await (await element(browser, `a[href="${route}"]`)).click()
            },
            { includes: 'Dynamic content', block: true }
          )

          await expect(await element(browser, '#top')).toHaveText(`Top: ${top}`)
          await expect(await element(browser, '#bottom')).toHaveText('Bottom: b1')
          await expect(await element(browser, '#connection-boundary')).toHaveText(
            'Loading connection...'
          )
        })

        await expect(await element(browser, '#top')).toHaveText(`Top: ${top}`)
        await expect(await element(browser, '#bottom')).toHaveText('Bottom: b1')
        await expect(await element(browser, '#dynamic-content')).toHaveText('Dynamic content')
      }
    }
  )

  test('caches a fully static on-demand param for repeated navigations', async ({ browser }) => {
    const top = randomUUID()
    const route = `/fully-static-params/${top}`
    const onMiss = await gate(next, 'vercel && adapter && onMiss')
    const startDate = Date.now()
    await openPage(browser, next, `/fallback-params-hub/${top}/start`, {
      async beforePageLoad() {
        await browser.clock.install()
        await browser.clock.setFixedTime(startDate)
      },
    })
    const act = createRouterAct(livePage())

    await act(
      async () => {
        await (await element(browser, `input[data-link-accordion="${route}"]`)).click()
        await (await element(browser, `a[href="${route}"]`)).click()
      },
      { includes: 'Top:' }
    )
    await expect(await element(browser, '#top')).toHaveText(`Top: ${top}`)

    if (onMiss) {
      // The cold navigation starts a background prerender. A revisit can
      // still render dynamically until that prerender is cached. Wait for
      // it on the server before testing that a revisit fills the client cache.
      await expect(async () => {
        const response = await fetch(next.url + route)
        await response.text()
        expect(response.status).toBe(200)
        expect(response.headers.get('x-vercel-cache')).toBe('HIT')
      }).toPass({ timeout: 3_000 })
    }

    for (const [index, step] of ['a', 'b'].entries()) {
      const hub = `/fallback-params-hub/${top}/${step}`
      await act(
        async () => {
          await (await element(browser, `input[data-link-accordion="${hub}"]`)).click()
          await (await element(browser, `a[href="${hub}"]`)).click()
        },
        { includes: `Fallback params hub ${step}` }
      )
      await expect(await element(browser, 'h1')).toHaveText(`Fallback params hub ${step}`)
      await browser.clock.setFixedTime(startDate + (index + 1) * 60_000)

      const navigate = async () => {
        await (await element(browser, `input[data-link-accordion="${route}"]`)).click()
        await (await element(browser, `a[href="${route}"]`)).click()
      }
      if ((isNextDeploy && !onMiss) || index > 0) {
        // Blocking miss handling marks the first response static. Dynamic
        // miss handling fills the client cache on the first revisit instead.
        await act(navigate, 'no-requests')
        await expect(await element(browser, '#top')).toHaveText(`Top: ${top}`)
        continue
      }

      await act(async () => {
        await act(navigate, { includes: 'Top:', block: true })

        // The first revisit fetches the completed prerender. The page remains
        // pending until that response reaches the client.
        expect(await (await element(browser, 'main')).textContent()).not.toContain(`Top: ${top}`)
      })
      await expect(await element(browser, '#top')).toHaveText(`Top: ${top}`)
    }
  })

  test('does not cache synchronous IO after a novel param resolves', async ({ browser }) => {
    const route = '/partial-fully-static-params/time'
    if (isNextDeploy && !(await gate(next, 'vercel && adapter && onMiss'))) {
      // The platform must prerender this cold route before it can resume it.
      // The prerender rejects the uncached timestamp instead of serving a
      // cacheable result.
      const response = await fetch(next.url + route)
      expect(response.status).toBe(500)
      expect(await response.text()).not.toContain('Top: time')
      return
    }
    const hub = '/fallback-params-hub/time/a'
    await openPage(browser, next, '/fallback-params-hub/time/start', {
      async beforePageLoad() {
        await browser.clock.install()
      },
    })
    const act = createRouterAct(livePage())

    await act(
      async () => {
        await (await element(browser, `input[data-link-accordion="${route}"]`)).click()
        await (await element(browser, `a[href="${route}"]`)).click()
      },
      { includes: 'Top:' }
    )
    const timestamp = await (await element(browser, '#timestamp')).textContent()
    expect(timestamp).not.toBe('')

    await act(
      async () => {
        await (await element(browser, `input[data-link-accordion="${hub}"]`)).click()
        await (await element(browser, `a[href="${hub}"]`)).click()
      },
      { includes: 'Fallback params hub a' }
    )
    await browser.clock.fastForward(60_000)

    await act(async () => {
      await act(
        async () => {
          await (await element(browser, `input[data-link-accordion="${route}"]`)).click()
          await (await element(browser, `a[href="${route}"]`)).click()
        },
        { includes: 'Top:', block: true }
      )

      expect(await (await element(browser, 'main')).textContent()).not.toContain('Top: time')
    })
    expect(await (await element(browser, '#timestamp')).textContent()).not.toBe(timestamp)
  })

  test('finishes a full prefetch after synchronous IO interrupts its shell', async ({
    browser,
  }) => {
    const route = '/fully-static-params/time'
    if (isNextDeploy && !(await gate(next, 'vercel && adapter && onMiss'))) {
      const response = await fetch(next.url + route)
      expect(response.status).toBe(500)
      return
    }

    await openPage(browser, next, '/fallback-params-hub/time/start')
    const act = createRouterAct(livePage())
    await act(
      async () => {
        await (await element(browser, `input[data-link-accordion="${route}"]`)).click()
        await (await element(browser, `a[href="${route}"]`)).click()
      },
      { includes: 'Top:' }
    )
    const timestamp = await (await element(browser, '#timestamp')).textContent()

    const hub = '/fallback-params-hub/time/a'
    await act(
      async () => {
        await (await element(browser, `input[data-link-accordion="${hub}"]`)).click()
        await (await element(browser, `a[href="${hub}"]`)).click()
      },
      { includes: 'Fallback params hub a' }
    )
    await act(
      async () => {
        await browser.evaluate('window.next.router.refresh()')
      },
      { includes: 'Fallback params hub a' }
    )

    // Refresh clears segment data and BFCache but retains the route tree. The
    // full prefetch must fetch new data without a cold static tree prerender.
    const fullPrefetchLink = `${route}#full-prefetch`
    await act(
      async () => {
        await (await element(browser, `input[data-link-accordion="${fullPrefetchLink}"]`)).click()
      },
      { includes: 'Top:' }
    )

    await act(async () => {
      await (await element(browser, `a[href="${fullPrefetchLink}"]`)).click()
    }, 'no-requests')
    await expect(await element(browser, '#top')).toHaveText('Top: time')
    expect(await (await element(browser, '#timestamp')).textContent()).not.toBe(timestamp)
  })

  test('caches runtime-prefetchable content from a navigation for instant second visit', async ({
    browser,
  }) => {
    await openPage(browser, next, '/', {
      async beforePageLoad() {
        await browser.clock.install()
      },
    })
    const act = createRouterAct(livePage())

    // First navigation — full dynamic request, no prefetch
    await act(
      async () => {
        await (await element(browser, 'a[href="/runtime-prefetchable"]')).click()
      },
      { includes: 'Dynamic content' }
    )

    // Verify all content is visible
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')
    await expect(await element(browser, '#search-params-boundary')).toContainText('Search params:')
    await expect(await element(browser, '#cookies-boundary')).toContainText('Cookie:')
    await expect(await element(browser, '#headers-boundary')).toContainText('Header:')
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')

    // Navigate back to home
    await browser.back()
    await expect(await element(browser, 'h1')).toHaveText('Home')

    // Second navigation — no time has passed, so both the static cache
    // (stale: 120s) and the runtime cache (stale: 30s from the
    // short-lived cache entry in CookiesContent) should still be fresh.
    // With instant { prefetch: 'runtime' }, runtime-prefetchable
    // content (cookies, headers, searchParams) should be cached from the
    // first navigation and show instantly alongside the static content.
    // Only truly dynamic content (connection()) needs a server request.
    await act(async () => {
      await act(
        async () => {
          await (await element(browser, 'a[href="/runtime-prefetchable"]')).click()
        },
        {
          includes: 'Dynamic content',
          block: true,
        }
      )

      // Static cached content should be visible
      await expect(await element(browser, '#cached-content')).toContainText('Cached content')

      // Runtime-prefetchable content should also be visible (cached from
      // the first navigation's embedded runtime prefetch stream)
      await expect(await element(browser, '#search-params-boundary')).toContainText(
        'Search params:'
      )
      await expect(await element(browser, '#cookies-boundary')).toContainText('Cookie:')
      await expect(await element(browser, '#headers-boundary')).toContainText('Header:')

      // Only connection() content should show a Suspense fallback — it's
      // truly dynamic and not runtime-prefetchable
      await expect(await element(browser, '#connection-boundary')).toHaveText(
        'Loading connection...'
      )
    })

    // After unblocking, all content should be visible
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')
    await expect(await element(browser, '#search-params-boundary')).toContainText('Search params:')
    await expect(await element(browser, '#cookies-boundary')).toContainText('Cookie:')
    await expect(await element(browser, '#headers-boundary')).toContainText('Header:')
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')

    // Navigate back to home again
    await browser.back()
    await expect(await element(browser, 'h1')).toHaveText('Home')

    // Fast-forward past the runtime cache's stale time (30s).
    await browser.clock.fastForward(60_000)

    // Third navigation — runtime cache is stale. Verify the navigation
    // blocks on a full server request (nothing is cached).
    //
    // TODO: Ideally, the static cache (120s stale) should survive and show
    // static content instantly even after the runtime cache expires. Currently
    // the runtime prefetch write (PPRRuntime) evicts the static cache entry
    // (PPR) via the fallback lookup in upsertSegmentEntry, so there's no
    // static fallback after the runtime entry expires. This needs a layered
    // cache approach where entries with different fetch strategies / stale
    // times coexist independently.
    await act(async () => {
      await act(
        async () => {
          await (await element(browser, 'a[href="/runtime-prefetchable"]')).click()
        },
        {
          includes: 'Dynamic content',
          block: true,
        }
      )

      // With a stale cache, nothing from the target page should be visible
      // while the request is blocked. The navigation stays on the home page.
      const mainText = await (await element(browser, 'main')).textContent()
      expect(mainText).not.toContain('Cached content')
      expect(mainText).not.toContain('Search params:')
      expect(mainText).not.toContain('Cookie:')
      expect(mainText).not.toContain('Header:')
      expect(mainText).not.toContain('Dynamic content')
    })

    // After unblocking, all content should be visible
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')
    await expect(await element(browser, '#search-params-boundary')).toContainText('Search params:')
    await expect(await element(browser, '#cookies-boundary')).toContainText('Cookie:')
    await expect(await element(browser, '#headers-boundary')).toContainText('Header:')
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')
  })

  test('caches runtime-prefetchable content from the initial HTML for subsequent navigations', async ({
    browser,
  }) => {
    // Start directly at /runtime-prefetchable — full HTML load, not a
    // client-side navigation. The RSC payload is inlined in the HTML and
    // includes an embedded runtime prefetch stream (`p` field) that the client
    // writes into the segment cache during hydration.
    await openPage(browser, next, '/runtime-prefetchable', {
      async beforePageLoad() {
        await browser.clock.install()
      },
    })
    const act = createRouterAct(livePage())

    // Wait for all content to stream in (the dynamic content uses connection()
    // + setTimeout, so it arrives late).
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content', {
      timeout: 3_000,
    })

    // Verify runtime-prefetchable content is also visible
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')
    await expect(await element(browser, '#search-params-boundary')).toContainText('Search params:')
    await expect(await element(browser, '#cookies-boundary')).toContainText('Cookie:')
    await expect(await element(browser, '#headers-boundary')).toContainText('Header:')

    // Navigate to the home page
    await act(async () => {
      await (await element(browser, 'a[href="/"]')).click()
    })
    await expect(await element(browser, 'h1')).toHaveText('Home')

    // Navigate back to the runtime-prefetchable page. The static content and
    // runtime-prefetchable content (cookies, headers, searchParams) should be
    // cached from the initial HTML load. Only truly dynamic content
    // (connection()) needs a server request.
    await act(async () => {
      await act(
        async () => {
          await (await element(browser, 'a[href="/runtime-prefetchable"]')).click()
        },
        {
          includes: 'Dynamic content',
          block: true,
        }
      )

      // While the dynamic request is blocked, verify that runtime-prefetchable
      // content is rendered instantly from the cache.
      await expect(await element(browser, '#cached-content')).toContainText('Cached content')
      await expect(await element(browser, '#search-params-boundary')).toContainText(
        'Search params:'
      )
      await expect(await element(browser, '#cookies-boundary')).toContainText('Cookie:')
      await expect(await element(browser, '#headers-boundary')).toContainText('Header:')

      // The truly dynamic content (connection()) is not runtime-prefetchable
      // and should still be in its loading state.
      await expect(await element(browser, '#connection-boundary')).toContainText(
        'Loading connection...'
      )
    })

    // After the outer act completes, the blocked dynamic response is released
    // and the truly dynamic content should be visible.
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')

    // Navigate back to home again
    await browser.back()
    await expect(await element(browser, 'h1')).toHaveText('Home')

    // Fast-forward past the runtime cache's stale time (30s).
    await browser.clock.fastForward(60_000)

    // Third navigation — runtime cache is stale. Verify the navigation
    // blocks on a full server request (nothing is cached).
    await act(async () => {
      await act(
        async () => {
          await (await element(browser, 'a[href="/runtime-prefetchable"]')).click()
        },
        {
          includes: 'Dynamic content',
          block: true,
        }
      )

      // With a stale cache, nothing from the target page should be visible
      // while the request is blocked.
      const mainText = await (await element(browser, 'main')).textContent()
      expect(mainText).not.toContain('Cached content')
      expect(mainText).not.toContain('Search params:')
      expect(mainText).not.toContain('Cookie:')
      expect(mainText).not.toContain('Header:')
      expect(mainText).not.toContain('Dynamic content')
    })

    // After unblocking, all content should be visible
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')
    await expect(await element(browser, '#search-params-boundary')).toContainText('Search params:')
    await expect(await element(browser, '#cookies-boundary')).toContainText('Cookie:')
    await expect(await element(browser, '#headers-boundary')).toContainText('Header:')
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')
  })

  test('caches a fully static page from the initial HTML for subsequent navigations', async ({
    browser,
  }) => {
    // Start directly at /fully-static — full HTML load, not a client-side
    // navigation. The RSC payload is inlined in the HTML and contains only
    // static (cached) content.
    await openPage(browser, next, '/fully-static', {
      async beforePageLoad() {
        await browser.clock.install()
      },
    })
    const act = createRouterAct(livePage())

    // Verify the page rendered fully via HTML
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')

    // Navigate to home
    await act(
      async () => {
        await (await element(browser, 'a[href="/"]')).click()
      },
      { includes: 'Home' }
    )
    await expect(await element(browser, 'h1')).toHaveText('Home')

    // Navigate back to /fully-static. Since it was fully static and cached
    // during the initial HTML load, no server requests should be needed.
    await act(async () => {
      await (await element(browser, 'a[href="/fully-static"]')).click()
    }, 'no-requests')
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')

    // Navigate back to home again
    await act(async () => {
      await (await element(browser, 'a[href="/"]')).click()
    }, 'no-requests')
    await expect(await element(browser, 'h1')).toHaveText('Home')

    // Fast-forward past the stale time (120s from cacheLife({ stale: 120 })).
    // Using 180s to stay well under the 300s default — if we accidentally
    // used the default instead of the collected stale time, this would
    // not expire and the test would fail.
    await browser.clock.fastForward(180_000)

    // Navigate to /fully-static again — cache is stale, so a server
    // request should be required.
    await act(
      async () => {
        await (await element(browser, 'a[href="/fully-static"]')).click()
      },
      { includes: 'Cached content' }
    )
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')
  })

  test('caches a partially static page from the initial HTML for subsequent navigations', async ({
    browser,
  }) => {
    // Start directly at /partially-static — full HTML load. The RSC payload
    // inlined in the HTML contains both cached and dynamic content.
    await openPage(browser, next, '/partially-static', {
      async beforePageLoad() {
        await browser.clock.install()
      },
    })
    const act = createRouterAct(livePage())

    // Verify the page rendered fully via HTML. Dynamic content streams in
    // with a delay, so use retry to wait for it.
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content', {
      timeout: 3_000,
    })

    // Navigate to home
    await act(
      async () => {
        await (await element(browser, 'a[href="/"]')).click()
      },
      { includes: 'Home' }
    )
    await expect(await element(browser, 'h1')).toHaveText('Home')

    // Navigate back to /partially-static. The embedded runtime prefetch was
    // cached during the initial HTML load, so cached content should be
    // available instantly while the dynamic content streams in.
    await act(async () => {
      await act(
        async () => {
          await (await element(browser, 'a[href="/partially-static"]')).click()
        },
        {
          includes: 'Dynamic content',
          block: true,
        }
      )

      // Cached content should be visible while the dynamic request is blocked
      await expect(await element(browser, '#cached-content')).toContainText('Cached content')

      // Dynamic content should show Suspense fallbacks
      await expect(await element(browser, '#connection-boundary')).toHaveText(
        'Loading connection...'
      )
    })

    // After unblocking, all content should be visible
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')
  })

  test('does not serve a partially static page from the cache after an initial HTML load without a runtime prefetch', async ({
    browser,
  }) => {
    // Start directly at the page, so it's a full HTML load. The page is a
    // partial prerender and doesn't use Partial Prefetching, so the initial
    // payload has dynamic content but no embedded runtime prefetch.
    await openPage(browser, next, '/partially-static-without-runtime-prefetch')
    const act = createRouterAct(livePage())

    await expect(await element(browser, '#cached-content')).toHaveText('Cached content')
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content', {
      timeout: 3_000,
    })

    await act(
      async () => {
        await (await element(browser, 'a[href="/"]')).click()
      },
      { includes: 'Home' }
    )
    await expect(await element(browser, 'h1')).toHaveText('Home')

    // Navigate back. The initial payload isn't a complete prerender, so it
    // must not be served from the cache as one. The navigation has to fetch
    // the dynamic content again.
    await act(
      async () => {
        await (
          await element(browser, 'a[href="/partially-static-without-runtime-prefetch"]')
        ).click()
      },
      { includes: 'Dynamic content' }
    )
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')
  })

  test('reuses cached page segment across different fallback params after navigation', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    const act = createRouterAct(livePage())

    // First navigation to /partial-fallback-params/foo — seeds the segment
    // cache. The shell of the embedded runtime prefetch doesn't depend on the
    // slug, so another slug can reuse it.
    await act(
      async () => {
        await (await element(browser, 'a[href="/partial-fallback-params/foo"]')).click()
      },
      { includes: 'Dynamic content' }
    )
    await expect(await element(browser, '#params-boundary')).toContainText('Param: foo')

    // Click the bar link. The page segment's shell should be reused from
    // cache, so the Suspense fallback for params should appear instantly.
    await act(async () => {
      await act(
        async () => {
          await (await element(browser, 'a[href="/partial-fallback-params/bar"]')).click()
        },
        {
          includes: 'Dynamic content',
          block: true,
        }
      )

      await expect(await element(browser, '#cached-content')).toContainText('Cached content')
      // The page segment is reused — params boundary shows Suspense fallback
      await expect(await element(browser, '#params-boundary')).toHaveText('Loading params...')
      await expect(await element(browser, '#connection-boundary')).toHaveText(
        'Loading connection...'
      )
    })

    // After unblocking, all content should be visible with the new param
    await expect(await element(browser, '#params-boundary')).toContainText('Param: bar')
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')
  })

  test('reuses cached page segment across different fallback params after initial HTML load', async ({
    browser,
  }) => {
    // Start directly at /partial-fallback-params/foo — full HTML load. The
    // runtime prefetch embedded in the initial RSC payload seeds the segment
    // cache with the page segment, whose shell doesn't depend on the slug.
    await openPage(browser, next, '/partial-fallback-params/foo')
    const act = createRouterAct(livePage())

    // Wait for all content to stream in
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content', {
      timeout: 3_000,
    })
    await expect(await element(browser, '#params-boundary')).toContainText('Param: foo')

    // Wait for a real request first, so the hydration-time write has finished.
    await act(
      async () => {
        await (await element(browser, 'a[href="/partial-fallback-params"]')).click()
      },
      { includes: 'Partial fallback params hub' }
    )

    // Click the bar link. The page segment should be reused from the cache
    // seeded by the initial HTML load.
    await act(async () => {
      await act(
        async () => {
          await (await element(browser, 'a[href="/partial-fallback-params/bar"]')).click()
        },
        {
          includes: 'Dynamic content',
          block: true,
        }
      )

      await expect(await element(browser, '#cached-content')).toContainText('Cached content')
      // The page segment is reused — params boundary shows Suspense fallback
      await expect(await element(browser, '#params-boundary')).toHaveText('Loading params...')
      await expect(await element(browser, '#connection-boundary')).toHaveText(
        'Loading connection...'
      )
    })

    // After unblocking, all content should be visible with the new param
    await expect(await element(browser, '#params-boundary')).toContainText('Param: bar')
    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')
  })

  test('reuses the shell of a complete prerender after navigation', async ({ browser }) => {
    await openPage(browser, next, '/')
    const act = createRouterAct(livePage())

    // Navigate to /complete-prerender-shell/foo, which is served as a complete
    // prerender. The response is itself a prefetch response, so its shell is
    // written into the cache, and the shell doesn't depend on the slug.
    await act(
      async () => {
        await (await element(browser, 'a[href="/complete-prerender-shell/foo"]')).click()
      },
      { includes: 'Param: foo' }
    )
    await expect(await element(browser, '#params-boundary')).toContainText('Param: foo')

    // Click the bar link. The page segment's shell should be reused from
    // cache, so the Suspense fallback for params should appear instantly.
    await act(async () => {
      await act(
        async () => {
          await (await element(browser, 'a[href="/complete-prerender-shell/bar"]')).click()
        },
        {
          includes: 'Param: bar',
          block: true,
        }
      )

      await expect(await element(browser, '#cached-content')).toContainText('Cached content')
      await expect(await element(browser, '#params-boundary')).toHaveText('Loading params...')
    })

    // After unblocking, the new param should be visible
    await expect(await element(browser, '#params-boundary')).toContainText('Param: bar')
  })

  test('reuses the shell of a complete prerender after initial HTML load', async ({ browser }) => {
    // Start directly at /complete-prerender-shell/foo — full HTML load of a
    // complete prerender. Its shell is cut from the initial Flight stream and
    // written into the cache.
    await openPage(browser, next, '/complete-prerender-shell/foo')
    const act = createRouterAct(livePage())

    await expect(await element(browser, '#params-boundary')).toContainText('Param: foo')

    // Wait for a real request first, so the hydration-time write has finished.
    await act(
      async () => {
        await (await element(browser, 'a[href="/complete-prerender-shell"]')).click()
      },
      { includes: 'Complete prerender shell hub' }
    )

    // Click the bar link. The page segment's shell should be reused from the
    // cache seeded by the initial HTML load.
    await act(async () => {
      await act(
        async () => {
          await (await element(browser, 'a[href="/complete-prerender-shell/bar"]')).click()
        },
        {
          includes: 'Param: bar',
          block: true,
        }
      )

      await expect(await element(browser, '#cached-content')).toContainText('Cached content')
      await expect(await element(browser, '#params-boundary')).toHaveText('Loading params...')
    })

    // After unblocking, the new param should be visible
    await expect(await element(browser, '#params-boundary')).toContainText('Param: bar')
  })

  test('does not reuse anything from a draft mode HTML load', async ({ browser }) => {
    await openPage(browser, next, '/api/draft/enable?to=/partial-fallback-params/foo')
    const act = createRouterAct(livePage())

    try {
      await expect(await element(browser, '#connection-boundary')).toContainText(
        'Dynamic content',
        { timeout: 3_000 }
      )
      await expect(await element(browser, '#params-boundary')).toContainText('Param: foo')

      // Wait for a real request first, so the hydration-time write has
      // finished.
      await act(
        async () => {
          await (await element(browser, 'a[href="/partial-fallback-params"]')).click()
        },
        { includes: 'Partial fallback params hub' }
      )

      await act(async () => {
        await act(
          async () => {
            await (await element(browser, 'a[href="/partial-fallback-params/bar"]')).click()
          },
          {
            includes: 'Dynamic content',
            block: true,
          }
        )

        // Draft mode doesn't keep 'use cache' results for the embedded
        // prefetch, so nothing is reusable.
        await expect(await element(browser, 'h1')).toHaveText('Partial fallback params hub')
        expect(await (await element(browser, 'main')).textContent()).not.toContain('Cached content')
      })

      await expect(await element(browser, '#params-boundary')).toContainText('Param: bar')
      await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')
    } finally {
      await browser.clearCookies()
    }
  })

  test('does not leak resolved param-specific content across params when using prefetch={true}', async ({
    browser,
  }) => {
    await openPage(browser, next, '/with-fallback-params')
    const act = createRouterAct(livePage())

    // 1. Unveil the foo link. With prefetch={true} this triggers a Full
    //    dynamic prefetch that returns the fully rendered page.
    await act(async () => {
      await (
        await element(browser, 'input[data-link-accordion="/with-fallback-params/foo"]')
      ).click()
    })

    // 2. Navigate to /with-fallback-params/foo using the prefetched data.
    await act(async () => {
      await (await element(browser, 'a[href="/with-fallback-params/foo"]')).click()
    }, 'no-requests')
    await expect(await element(browser, '#params-boundary')).toHaveText('Param: foo', {
      timeout: 3_000,
    })

    // 3. Return to the hub via the layout's back link.
    await (await element(browser, 'a[href="/with-fallback-params"]')).click()
    await expect(await element(browser, 'h1')).toHaveText('Fallback Params Hub', { timeout: 3_000 })

    // 4. Unveil the bar link.
    await act(async () => {
      await (
        await element(browser, 'input[data-link-accordion="/with-fallback-params/bar"]')
      ).click()
    })

    // 5. Navigate to /with-fallback-params/bar; should render bar's content
    //    (sourced from the bar prefetch in step 4), not foo's.
    await act(async () => {
      await (await element(browser, 'a[href="/with-fallback-params/bar"]')).click()
    }, 'no-requests')
    await expect(async () => {
      const barContent = await (await element(browser, '#params-boundary')).textContent()
      expect(barContent).toBe('Param: bar')
      expect(barContent).not.toContain('foo')
    }).toPass({ timeout: 3_000 })
  })

  test('does not reuse a full prefetch for a different param that is read after connection()', async ({
    browser,
  }) => {
    await openPage(browser, next, '/dynamic-param')
    const act = createRouterAct(livePage())

    // Full prefetch of /dynamic-param/a. The page reads the param only after
    // connection(), so the read happens in the dynamic part of the response.
    await act(
      async () => {
        await (await element(browser, 'input[data-link-accordion="/dynamic-param/a"]')).click()
      },
      { includes: 'Param: a' }
    )

    // Navigating to /dynamic-param/b must not be served from a's prefetch.
    await act(
      async () => {
        await (await element(browser, 'input[data-link-accordion="/dynamic-param/b"]')).click()
        await (await element(browser, 'a[href="/dynamic-param/b"]')).click()
      },
      { includes: 'Param: b' }
    )
    await expect(await element(browser, '#dynamic-param')).toHaveText('Param: b')
  })

  // A `prefetch` config that enables Partial Prefetching ('partial') also opts
  // the route into runtime Cached Navigations, even though this fixture does
  // not set the global `partialPrefetching` flag.
  async function expectRuntimeCachedOnSecondNavigation(browser: Browser, route: string) {
    await openPage(browser, next, '/', {
      async beforePageLoad() {
        await browser.clock.install()
      },
    })
    const act = createRouterAct(livePage())

    // First navigation — full dynamic request, no prefetch.
    await act(
      async () => {
        await (await element(browser, `a[href="${route}"]`)).click()
      },
      { includes: 'Dynamic content' }
    )
    await expect(await element(browser, '#cached-content')).toContainText('Cached content')

    // Navigate back to home.
    await browser.back()
    await expect(await element(browser, 'h1')).toHaveText('Home')

    // Second navigation — the request-derived content was runtime-cached from
    // the first navigation and shows instantly even with the dynamic request
    // blocked. Only connection() needs a server request.
    await act(async () => {
      await act(
        async () => {
          await (await element(browser, `a[href="${route}"]`)).click()
        },
        { includes: 'Dynamic content', block: true }
      )

      await expect(await element(browser, '#cached-content')).toContainText('Cached content')
      await expect(await element(browser, '#search-params-boundary')).toContainText(
        'Search params:'
      )
      await expect(await element(browser, '#cookies-boundary')).toContainText('Cookie:')
      await expect(await element(browser, '#headers-boundary')).toContainText('Header:')
      await expect(await element(browser, '#connection-boundary')).toHaveText(
        'Loading connection...'
      )
    })

    await expect(await element(browser, '#connection-boundary')).toContainText('Dynamic content')
  }

  test('runtime-caches a route with prefetch = "partial"', async ({ browser }) => {
    await expectRuntimeCachedOnSecondNavigation(browser, '/prefetch-partial')
  })
})
