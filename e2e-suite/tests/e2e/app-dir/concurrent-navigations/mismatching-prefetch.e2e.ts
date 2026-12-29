// Ported from test/e2e/app-dir/concurrent-navigations/mismatching-prefetch.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

test.describe('mismatching prefetch', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/concurrent-navigations/mismatching-prefetch.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('disabled in development', () => {})
    return
  }

  function relativeHref(href: string) {
    const url = new URL(href)
    return url.pathname + url.search + url.hash
  }

  test(
    'recovers when a navigation rewrites to a different route than the one ' +
      'that was prefetched',
    async ({ browser }) => {
      let page!: LivePage
      await openPage(browser, next, '/mismatching-prefetch', {
        beforePageLoad(p) {
          page = p
        },
      })
      const act = createRouterAct(page)

      // Reveal the link to trigger a prefetch of page A.
      const toggle = browser.locator(
        'input[data-link-accordion="/mismatching-prefetch/dynamic-page/a?mismatch-rewrite=./b"]'
      )
      await toggle.waitFor({ timeout: 5_000 })
      await act(async () => await toggle.click(), {
        includes: 'Loading a...',
      })

      // When we click the link to navigate, the navigation will rewrite to
      // a different route than the one that was prefetched.
      await act(
        async () => {
          const link = browser.locator(
            'a[href="/mismatching-prefetch/dynamic-page/a?mismatch-rewrite=./b"]'
          )
          await link.waitFor({ timeout: 5_000 })
          await link.click()
          // Immediately after the click, the app navigates to the loading state
          // that was prefetched, which is for page A.
          const pageALoading = browser.locator('#dynamic-page-loading-a')
          await pageALoading.waitFor({ timeout: 5_000 })
          expect(relativeHref(await browser.url())).toBe(
            '/mismatching-prefetch/dynamic-page/a?mismatch-rewrite=./b'
          )
          expect(await pageALoading.textContent()).toBe('Loading a...')

          // Simultaneously, the dynamic content for page A is requested.
        },
        // When the dynamic request is received, Next.js will discover that the
        // route has changed and rewrite to page B. The client will detect a
        // mismatch and render again using the new route from the server.
        //
        // This shouldn't require a second dynamic request, though, because we
        // can reuse the data sent by the server. So, page B should only render
        // once on the server.
        [{ includes: 'Dynamic page b' }]
      )

      // The redirected page loads successfully.
      const pageBContent = browser.locator('#dynamic-page-content-b')
      await pageBContent.waitFor({ timeout: 5_000 })
      expect(await pageBContent.textContent()).toBe('Dynamic page b')

      // The browser's URL hasn't changed, because this was a rewrite, not
      // a redirect.
      expect(relativeHref(await browser.url())).toBe(
        '/mismatching-prefetch/dynamic-page/a?mismatch-rewrite=./b'
      )
    }
  )
})
