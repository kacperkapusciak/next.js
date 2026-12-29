// Ported from test/e2e/app-dir/segment-cache/prefetch-app-shell-revalidation/prefetch-app-shell-revalidation.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createRouterAct } from '../../../../../support/router-act.ts'
import { forceGate } from '../../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../../support/open.ts'
import { element } from '../segment-cache.util.ts'

// The fixture rewrites value.json during requests; deployments do not provide
// a writable, shared application filesystem.
// @force-gate !deploy
test.describe('App Shell revalidation', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/segment-cache/prefetch-app-shell-revalidation/prefetch-app-shell-revalidation.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('is skipped', () => {})
    return
  }

  type MarkedWindow = Window & { __beforeNavigation?: boolean }

  async function updateCachedValue() {
    await fetch(next.url + '/update-cached-value', { method: 'POST' })
  }
  async function resetCachedValue() {
    await fetch(next.url + '/reset-cached-value', { method: 'POST' })
  }
  async function updateAndWaitForRevalidation(route: string) {
    await updateCachedValue()
    await expect(async () => {
      const response = await fetch(next.url + route).then((res) => res.text())
      expect(response).toContain(`Cached value: updated`)
    }).toPass({ timeout: 3_000 })
    console.log(`--------------------------------------`)
    console.log(`${route} :: finished revalidating`)
    console.log(`--------------------------------------`)
  }

  const linkAccordionSelector = ({ prefetch, href }: { prefetch: 'auto' | true; href: string }) =>
    `input[data-prefetch="${prefetch}"][data-link-accordion="${href}"]`

  // The tests are split into two to avoid dealing with browser caches
  // after a revalidation.
  // We do two assertions:
  // 1. The page uses static requests if the page doesn't use runtime data
  //    (when the cache returns its initial value)
  // 2. The page uses runtime follow-ups when the page *does* use runtime data
  //    (when the cache returns its updated value)

  for (const { description, route } of [
    {
      description: 'static page that only starts reading cookies in the shell after a revalidation',
      route: '/static-conditional-cookies-in-shell/static-shell-equal-to-prefetch',
    },
    {
      // A variation of the previous test that includes prefetch-only content,
      // to make sure that this also works if the extracted static shell is not
      // equal to the static prefetch.
      description:
        'static page with prefetch-only content that only starts reading cookies in the shell after a revalidation',
      route: '/static-conditional-cookies-in-shell/static-shell-smaller-than-prefetch',
    },
  ]) {
    test.describe(description, () => {
      // We should upgrade from a static shell to a runtime shell after a revalidation
      // despite the build-time hints being stale.

      test.afterAll(() => resetCachedValue())

      test('uses static requests when the page does not use cookies', async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal a link to the page.
        // It was fully static during build, so it should use static requests.
        await act(async () => {
          await (
            await element(browser, linkAccordionSelector({ href: route, prefetch: 'auto' }))
          ).click()
        }, [
          // Only a static request.
          { includes: 'Cached value: original', kind: 'static' },
          { includes: '', kind: 'runtime', block: 'reject' },
        ])

        // The route is fully static, so we should navigate without extra requests.
        await act(async () => {
          await (await element(browser, `a[href="${route}"]`)).click()
        }, 'no-requests')
      })

      test('starts using runtime requests when the page starts using cookies in the shell after a revalidation', async ({
        browser,
      }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Update the cache and for revalidation to settle before opening the page
        await updateAndWaitForRevalidation(route)

        // Reveal a link to the page. We should see revalidated content.
        // After the revalidation, the page starts using cookies in the shell.
        await act(async () => {
          await (
            await element(browser, linkAccordionSelector({ href: route, prefetch: 'auto' }))
          ).click()
        }, [
          // First, a static request (because the page was statically optimized at
          // build time). This response should signal to the client router that
          // runtime requests are still needed.
          { includes: 'Cached value: updated', kind: 'static' },
          // Then, a runtime shell follow-up.
          { includes: 'Cookie data', kind: 'runtime' },
          // This should be a runtime shell, i.e. we should not see runtime
          // prefetch content.
          {
            includes: 'Runtime prefetch data (behind cookies)',
            block: 'reject',
          },
        ])

        // The runtime shell supplies cookies immediately. Navigation fills the
        // remaining prefetch-stage holes.
        await browser.evaluate(() => ((window as MarkedWindow).__beforeNavigation = true))
        await act(
          async () => {
            await (await element(browser, `a[href="${route}"]`)).click()

            // We should show contents from the runtime shell while navigating.
            await expect(await element(browser, '#cookie-data')).toHaveText('Cookie data')
          },
          { includes: 'Runtime prefetch data (behind cookies)' }
        )
        expect(
          await browser.evaluate(() => (window as MarkedWindow).__beforeNavigation ?? null)
        ).toBe(true)
        await expect(await element(browser, '#cookie-data')).toHaveText('Cookie data')
        await expect(await element(browser, '#cookies-runtime-prefetch-data')).toHaveText(
          'Runtime prefetch data (behind cookies)'
        )
      })
    })
  }

  for (const { description, route, hasPrefetchData } of [
    {
      description:
        'partial page that only starts reading cookies in the shell after a revalidation',
      route: '/partial-conditional-cookies-in-shell/static-shell-equal-to-prefetch',
      hasPrefetchData: false,
    },
    {
      // A variation of the previous test that includes prefetch-only content,
      // to make sure that this also works if the extracted static shell is not
      // equal to the static prefetch.
      description:
        'partial page with prefetch-only content that only starts reading cookies in the shell after a revalidation',
      route: '/partial-conditional-cookies-in-shell/static-shell-smaller-than-prefetch',
      hasPrefetchData: true,
    },
  ]) {
    test.describe(description, () => {
      // We should upgrade from a static shell to a runtime shell after a revalidation
      // despite the build-time hints being stale.

      test.afterAll(() => resetCachedValue())

      test('uses static requests when the page does not use cookies', async ({ browser }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal a link to the page.
        // It used dynamic data during build, so it's partial, but it did not
        // use runtime data, so it should use static requests.
        await act(async () => {
          await (
            await element(browser, linkAccordionSelector({ href: route, prefetch: 'auto' }))
          ).click()
        }, [
          // Only a static request.
          { includes: 'Cached value: original', kind: 'static' },
          { includes: '', kind: 'runtime', block: 'reject' },
        ])

        if (hasPrefetchData) {
          // The route has static prefetch-only data. We should be showing it
          // while the navigation is pending (instead of the extracted static app shell)
          await act(async () => {
            await (await element(browser, `a[href="${route}"]`)).click()

            await expect(await element(browser, '#prefetch-data')).toHaveText('Prefetch data')
          })
        }
      })

      test('starts using runtime requests when the page starts using cookies after a revalidation', async ({
        browser,
      }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Update the cache and for revalidation to settle before opening the page
        await updateAndWaitForRevalidation(route)

        // Reveal a link to the page. We should see revalidated content.
        // After the revalidation, the page starts using cookies in the shell.
        await act(async () => {
          await (
            await element(browser, linkAccordionSelector({ href: route, prefetch: 'auto' }))
          ).click()
        }, [
          // First, a static request (because the page was statically optimized at build time).
          // This response should signal to the client router that runtime requests are still needed.
          { includes: 'Cached value: updated', kind: 'static' },
          // Then, a runtime shell follow-up.
          { includes: 'Cookie data', kind: 'runtime' },
          // This should be a runtime shell, i.e. we should not see runtime prefetch content.
          {
            includes: 'Runtime prefetch data (behind cookies)',
            block: 'reject',
          },
        ])

        // Navigate to the page.
        await act(async () => {
          await (await element(browser, `a[href="${route}"]`)).click()

          // We should show contents from the runtime shell while navigating.
          await expect(await element(browser, '#cookie-data')).toHaveText('Cookie data')
        }, [{ includes: 'Dynamic data' }])

        await expect(await element(browser, '#dynamic-data')).toHaveText('Dynamic data')
      })
    })
  }

  test.describe('partial page that only starts reading cookies in the prefetch after a revalidation', () => {
    // We should upgrade from a static shell to a runtime shell after a revalidation
    // despite the build-time hints being stale.

    const route = '/partial-conditional-cookies-in-prefetch'
    test.afterAll(() => resetCachedValue())

    test('uses static requests when the page does not use cookies', async ({ browser }) => {
      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      // Reveal a link to the page.
      // It used dynamic data during build, so it's partial, but it did not
      // use runtime data, so it should use static requests.
      await act(async () => {
        await (
          await element(browser, linkAccordionSelector({ href: route, prefetch: 'auto' }))
        ).click()
      }, [
        // Only a static request.
        { includes: 'Cached value: original', kind: 'static' },
        { includes: '', kind: 'runtime', block: 'reject' },
      ])

      // The route has static prefetch-only data. We should be showing it
      // while the navigation is pending (instead of the extracted static app shell)
      await act(async () => {
        await (await element(browser, `a[href="${route}"]`)).click()

        await expect(await element(browser, '#prefetch-data')).toHaveText('Prefetch data')
      })
    })

    test('starts using runtime requests when the page starts using cookies after a revalidation', async ({
      browser,
    }) => {
      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      // Update the cache and for revalidation to settle before opening the page
      await updateAndWaitForRevalidation(route)

      // Reveal a prefetch-auto link to the page. We should see revalidated content.
      // After the revalidation, the page starts using cookies in the prefetch,
      // so we should not fetch a runtime shell.
      await act(async () => {
        await (
          await element(browser, linkAccordionSelector({ href: route, prefetch: 'auto' }))
        ).click()
      }, [
        // First, a static request (because the page was statically optimized at build time).
        // This response should signal to the client router that runtime requests are still needed,
        // but only for prefetches, not shells.
        { includes: 'Cached value: updated', kind: 'static' },
        // There should not be a runtime follow up.
        { includes: '', kind: 'runtime', block: 'reject' },
      ])

      // Reveal a prefetch-true link to the page.
      // We have a sufficient shell, but the prefetch requires runtime data.
      await act(async () => {
        await (
          await element(browser, linkAccordionSelector({ href: route, prefetch: true }))
        ).click()
      }, [{ includes: 'Runtime prefetch data (behind cookies)', kind: 'runtime' }])

      // Navigate to the page.
      await act(async () => {
        await (await element(browser, `a[href="${route}"]`)).click()

        // We should show contents from the runtime prefetch while navigating.
        await expect(await element(browser, '#cookie-data')).toHaveText('Cookie data')
        await expect(await element(browser, '#cookies-runtime-prefetch-data')).toHaveText(
          'Runtime prefetch data (behind cookies)'
        )
      }, [{ includes: 'Dynamic data' }])

      await expect(await element(browser, '#dynamic-data')).toHaveText('Dynamic data')
    })

    test('shows static prefetch content if the runtime follow-up has not finished', async ({
      browser,
    }) => {
      let page!: LivePage
      await openPage(browser, next, '/', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page, { includeAppShellRequests: true })

      // Update the cache and for revalidation to settle before opening the page
      await updateAndWaitForRevalidation(route)

      // Reveal a prefetch-auto link to the page. We should see revalidated content.
      // After the revalidation, the page starts using cookies in the prefetch,
      // so we should not fetch a runtime shell.
      await act(async () => {
        await (
          await element(browser, linkAccordionSelector({ href: route, prefetch: 'auto' }))
        ).click()
      }, [
        // First, a static request (because the page was statically optimized at build time).
        // This response should signal to the client router that runtime requests are still needed,
        // but only for prefetches, not shells.
        { includes: 'Cached value: updated', kind: 'static' },
        // There should not be a runtime follow up.
        { includes: '', kind: 'runtime', block: 'reject' },
      ])

      // Reveal a prefetch-true link to the page, but block its response, and navigate.
      // We have a sufficient shell, but the prefetch requires runtime data.
      // Howver, the the runtime request is blocked, so the client has to use
      // the static data it prefetched from the first requests.
      await act(async () => {
        await act(async () => {
          await (
            await element(browser, linkAccordionSelector({ href: route, prefetch: true }))
          ).click()
        }, [
          {
            includes: 'Runtime prefetch data (behind cookies)',
            kind: 'runtime',
            block: true,
          },
        ])
        // Navigate while the runtime prefetch is blocked.
        await (await element(browser, `a[href="${route}"]`)).click()

        // The page has no params, so the static shell and the full static
        // prefetch are cached at the same key. The full prefetch needs runtime
        // data but the shell doesn't, so the shell wins and we show it until
        // the runtime follow-up finishes.
        // TODO: collect-segment-data should send only the shell when the full
        // static payload needs runtime data but its shell doesn't.
        await expect(await element(browser, '#prefetch-data-fallback')).toHaveText(
          'Loading prefetch data...'
        )
        // Prefetch content blocked behind cookies is not visible, even as a fallback.
        expect(await browser.locator('#cookies-runtime-prefetch-data-fallback').count()).toBe(0)
      })
    })
  })

  test.describe('partial pages that change whether the shell is static (while keeping the prefetch runtime)', () => {
    test.describe('only reading cookies in the prefetch at build, but then also reading them in the shell after a revalidation', () => {
      // We should upgrade from a static shell to a runtime shell after a revalidation
      // despite the build-time hints being stale.
      // Usage of runtime data in the shell and prefetch should be tracked separately.

      const route = '/partial-conditional-cookies-in-both/first-prefetch-then-shell'
      test.afterAll(() => resetCachedValue())

      test('uses static requests for the shell when the shell does not use cookies', async ({
        browser,
      }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal a link to the page.
        // It used dynamic data during build, so it's partial, but it did not
        // use runtime data in the shell, so it should use static requests.
        await act(async () => {
          await (
            await element(browser, linkAccordionSelector({ href: route, prefetch: 'auto' }))
          ).click()
        }, [
          // Only a static request for the shell.
          { includes: 'No cookies used in the shell', kind: 'static' },
          // This should only show up after the revalidation.
          { includes: 'Cookie data in shell', block: 'reject' },
          // No runtime requests.
          { includes: '', kind: 'runtime', block: 'reject' },
        ])

        // Reveal a prefetch-true link.
        // The page used cookies in the prefetch, so it should use a runtime request for it.
        await act(async () => {
          await (
            await element(browser, linkAccordionSelector({ href: route, prefetch: true }))
          ).click()
        }, [{ includes: 'Cookie data in prefetch', kind: 'runtime' }])

        // Navigate to the page.
        // We should be showing the cookie data from the prefetch while the navigation is pending.
        await act(async () => {
          await (await element(browser, `a[href="${route}"]`)).click()

          await expect(await element(browser, '#cookie-data')).toHaveText('Cookie data in prefetch')
          // This was a prefetch, so we should have prefetch-only data.
          await expect(await element(browser, '#cookies-runtime-prefetch-data')).toHaveText(
            'Runtime prefetch data (behind cookies)'
          )
        }, [{ includes: 'Dynamic data' }])

        await expect(await element(browser, '#dynamic-data')).toHaveText('Dynamic data')
      })

      test('starts using runtime requests for the shell when the page starts using cookies in the shell after a revalidation', async ({
        browser,
      }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Update the cache and for revalidation to settle before opening the page
        await updateAndWaitForRevalidation(route)

        // Reveal a prefetch-auto link to the page. We should see revalidated content.
        // After the revalidation, the page starts using cookies in the shell,
        // so we should fetch a runtime shell.
        await act(async () => {
          await (
            await element(browser, linkAccordionSelector({ href: route, prefetch: 'auto' }))
          ).click()
        }, [
          // First, a static request (because the page was statically optimized at build time).
          // This response should signal to the client router that runtime shells are needed.
          { includes: 'Cached value: updated', kind: 'static' },
          // This should not show up anymore after the revalidation.
          { includes: 'No cookies used in the shell', block: 'reject' },
          // Runtime follow-up, because the static shell is now insufficient.
          {
            includes: 'Cookie data in shell',
            kind: 'runtime',
          },
        ])

        // Reveal a prefetch-true link to the page.
        // The prefetch also requires runtime data.
        await act(async () => {
          await (
            await element(browser, linkAccordionSelector({ href: route, prefetch: true }))
          ).click()
        }, [
          {
            includes: 'Runtime prefetch data (behind cookies)',
            kind: 'runtime',
          },
        ])

        // Navigate to the page.
        await act(async () => {
          await (await element(browser, `a[href="${route}"]`)).click()

          // We should show contents from the runtime prefetch while navigating.
          await expect(await element(browser, '#cookie-data')).toHaveText('Cookie data in shell')
          await expect(await element(browser, '#cookies-runtime-prefetch-data')).toHaveText(
            'Runtime prefetch data (behind cookies)'
          )
        }, [{ includes: 'Dynamic data' }])

        await expect(await element(browser, '#dynamic-data')).toHaveText('Dynamic data')
      })
    })

    test.describe('reading cookies in the shell at build, but then only reading them in the prefetch after a revalidation', () => {
      // We *cannot* downgrade from a runtime shell to a static shell after a revalidation,
      // because we'll continue using a runtime request for the shell based on stale hints.

      const route = '/partial-conditional-cookies-in-both/first-shell-then-prefetch'
      test.afterAll(() => resetCachedValue())

      test('uses runtime requests for the shell and prefetch when the shell uses cookies', async ({
        browser,
      }) => {
        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Reveal a link to the page.
        // It used dynamic data during build, so it's partial.
        // It used runtime data in the shell, so we should use runtime requests for it.
        await act(async () => {
          await (
            await element(browser, linkAccordionSelector({ href: route, prefetch: 'auto' }))
          ).click()
        }, [
          // A runtime request for the shell.
          { includes: 'Cookie data in shell', kind: 'runtime' },
          // This should only show up after the revalidation.
          { includes: 'No cookies used in the shell', block: 'reject' },
          // Should not use a static request.
          {
            includes: 'Cached value: original',
            kind: 'static',
            block: 'reject',
          },
        ])

        // Reveal a prefetch-true link.
        // The page used cookies in the shell, which makes the prefetch use runtime requests as well.
        await act(async () => {
          await (
            await element(browser, linkAccordionSelector({ href: route, prefetch: true }))
          ).click()
        }, [
          {
            includes: 'Runtime prefetch data (behind cookies)',
            kind: 'runtime',
          },
          // This should only show up after a revalidation.
          { includes: 'Cookie data in prefetch', block: 'reject' },
        ])

        // Navigate to the page.
        // We should be showing the cookie data from the prefetch while the navigation is pending.
        await act(async () => {
          await (await element(browser, `a[href="${route}"]`)).click()

          await expect(await element(browser, '#cookie-data')).toHaveText('Cookie data in shell')
          // This was a prefetch, so we should have prefetch-only data.
          await expect(await element(browser, '#cookies-runtime-prefetch-data')).toHaveText(
            'Runtime prefetch data (behind cookies)'
          )
        })

        await expect(await element(browser, '#dynamic-data')).toHaveText('Dynamic data')
      })

      test('continues using runtime requests for the shell even after the shell stopped using cookies', async ({
        browser,
      }) => {
        // This is an unfortunate consequence of the static hints only being computed
        // at build-time -- there is no way for us to stop using a runtime shell.

        let page!: LivePage
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            page = p
          },
        })
        const act = createRouterAct(page, { includeAppShellRequests: true })

        // Update the cache and for revalidation to settle before opening the page
        await updateAndWaitForRevalidation(route)

        // Reveal a prefetch-auto link to the page. We should see revalidated content.
        // After the revalidation, the page stops using cookies in the shell,
        // but we have no way of knowing this without performing the request.
        await act(async () => {
          await (
            await element(browser, linkAccordionSelector({ href: route, prefetch: 'auto' }))
          ).click()
        }, [
          {
            includes: 'No cookies used in the shell',
            kind: 'runtime',
          },
          // This should stop showing up after the revalidation.
          {
            includes: 'Cookie data in shell',
            block: 'reject',
          },
        ])

        // Reveal a prefetch-true link to the page.
        // The prefetch also requires runtime data.
        await act(async () => {
          await (
            await element(browser, linkAccordionSelector({ href: route, prefetch: true }))
          ).click()
        }, [
          {
            includes: 'Runtime prefetch data (behind cookies)',
            kind: 'runtime',
          },
          // This should stop showing up after the revalidation.
          {
            includes: 'Cookie data in shell',
            block: 'reject',
          },
        ])

        // Navigate to the page.
        await act(async () => {
          await (await element(browser, `a[href="${route}"]`)).click()

          // We should show contents from the runtime prefetch while navigating.
          await expect(await element(browser, '#cookie-data')).toHaveText('Cookie data in prefetch')
          await expect(await element(browser, '#cookies-runtime-prefetch-data')).toHaveText(
            'Runtime prefetch data (behind cookies)'
          )
        }, [{ includes: 'Dynamic data' }])

        await expect(await element(browser, '#dynamic-data')).toHaveText('Dynamic data')
      })
    })
  })
})
