// Ported from test/e2e/app-dir/optimistic-routing-parallel-catchall-scroll/optimistic-routing-parallel-catchall-scroll.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

// Reporter's shape: an active parallel catch-all slot nested under [locale].
// app/[locale]/(main)/@desktopNav/[...catchAll]/page.tsx
// app/[locale]/(main)/f/[slug]/page.tsx
test.describe(
  'optimistic-routing-parallel-catchall-scroll',
  { skip: isNextDev && 'route prediction is only used in production builds' },
  () => {
    const next = createNextApp({
      source:
        'test/e2e/app-dir/optimistic-routing-parallel-catchall-scroll/optimistic-routing-parallel-catchall-scroll.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    async function setup(browser: Browser) {
      let act!: ReturnType<typeof createRouterAct>
      const navigationRequests = new Map<string, number>()
      const navigationRouterStates = new Map<string, string>()
      await openPage(browser, next, '/en-de/f/men', {
        beforePageLoad(page) {
          act = createRouterAct(page)
          page.on('request', (request) => {
            const headers = request.headers()
            if (headers.rsc === undefined) return
            if (headers['next-router-prefetch'] !== undefined) return
            const pathname = new URL(request.url()).pathname
            navigationRequests.set(pathname, (navigationRequests.get(pathname) ?? 0) + 1)
            if (!navigationRouterStates.has(pathname)) {
              navigationRouterStates.set(
                pathname,
                decodeURIComponent(headers['next-router-state-tree'] ?? '')
              )
            }
          })
        },
      })
      // Teach the known-route trie the /[locale]/f/[slug] pattern from a
      // different URL, so its catch-all slot param is 'f/women'.
      await act(async () => {
        await browser
          .locator('input[data-link-accordion="/en-de/f/women"]')
          .first()
          .click({ timeout: 5_000 })
      })
      return { act, navigationRequests, navigationRouterStates }
    }

    test('scrolls to top on a locale replace that stays on /f/[slug]', async ({ browser }) => {
      const { act, navigationRequests } = await setup(browser)

      await browser.evaluate('window.scrollTo(0, document.body.scrollHeight)')
      expect(await browser.evaluate('window.scrollY')).toBeGreaterThan(0)

      await act(async () => {
        await browser.locator('#switch-locale').click({ timeout: 5_000 })
      })

      await browser.locator('#heading').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#heading')).toHaveText('Featured de-de/herren')
      await browser.locator('#desktop-nav').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#desktop-nav')).toHaveText('Nav f/herren')
      expect({
        navigationRequests: navigationRequests.get('/de-de/f/herren'),
        scrollY: await browser.evaluate('window.scrollY'),
      }).toEqual({ navigationRequests: 1, scrollY: 0 })
    })

    test('predicts the parallel catch-all param from the URL', async ({ browser }) => {
      const { act, navigationRouterStates } = await setup(browser)

      await act(async () => {
        await browser.locator('#switch-locale').click({ timeout: 5_000 })
      })

      await browser.locator('#desktop-nav').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#desktop-nav')).toHaveText('Nav f/herren')
      // The navigation request is sent with the predicted route tree. The slot's
      // catch-all is read from the target URL instead of being reused from the
      // URL the pattern was learned from.
      const routerState = navigationRouterStates.get('/de-de/f/herren')
      expect(routerState).toContain('["locale","de-de","d"')
      expect(routerState).toContain('["slug","herren","d"')
      expect(routerState).toContain('["catchAll","f/herren","c"')
    })
  }
)
