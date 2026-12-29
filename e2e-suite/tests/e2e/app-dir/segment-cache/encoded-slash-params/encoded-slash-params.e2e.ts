// Ported from test/e2e/app-dir/segment-cache/encoded-slash-params/encoded-slash-params.test.ts
import { test } from '@e2e-dev/web'
import { createRouterAct, type RouterAct } from '../../../../../support/router-act.ts'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { element } from '../segment-cache.util.ts'

/**
 * When a dynamic param contains a percent-encoded forward slash (`%2F`), the
 * client double-encodes the URL part when deriving its segment cache key, while
 * the server encodes the decoded value once. The resulting segment mismatch
 * causes the navigation reducer to invalidate the entire route cache, so any
 * later prefetch for the same URL re-fetches the route tree
 * (`next-router-segment-prefetch: /_tree`).
 *
 * The fixture is intentionally fully dynamic (no `generateStaticParams`): a
 * statically prerendered file is served from the CDN without the `%2F`
 * round-trip the bug depends on.
 */
test.describe('segment cache - encoded slash params', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/encoded-slash-params/encoded-slash-params.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('prefetching is disabled in dev mode', () => {})
    return
  }

  for (const { label, href } of [
    { label: 'unencoded param', href: '/foo' },
    { label: 'encoded slash in param', href: '/foo%2Fbar' },
  ]) {
    test.describe(label, () => {
      test('back navigation does not refetch the route tree', async ({ browser }) => {
        let act!: RouterAct
        await openPage(browser, next, '/', {
          beforePageLoad(p) {
            act = createRouterAct(p)
          },
        })

        // Reveal the link — wait for the prefetch to settle.
        await act(async () => {
          const toggle = await element(browser, `input[data-link-accordion="${href}"]`)
          await toggle.click()
        })

        // Click through. The prefetched data should satisfy this nav.
        const link = await element(browser, `a[href="${href}"]`)
        await act(async () => {
          await link.click()
        })
        await element(browser, '[data-slug-page]')

        // Browser back to the home page, then ensure the link is revealed. The
        // route tree cache already has an entry for the URL — the re-prefetch on
        // Link mount must not fire any requests. With the encoded-slash bug, the
        // cache lookup misses and a `next-router-segment-prefetch: /_tree`
        // request goes out.
        await act(async () => {
          await browser.back()
          await element(browser, '#hub')

          // BFCache restoration of `useState` is browser-dependent. If the Link
          // isn't in the DOM (checkbox unchecked), click the toggle to reveal it.
          const linkSelector = `a[href="${href}"]`
          if (
            !(await browser.evaluate(
              (selector: string) => !!document.querySelector(selector),
              linkSelector
            ))
          ) {
            const toggle = await element(browser, `input[data-link-accordion="${href}"]`)
            await toggle.click()
          }

          await element(browser, linkSelector)
        }, 'no-requests')
      })
    })
  }
})
