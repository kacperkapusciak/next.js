import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { expectGateLazy, forceGate, gate } from '../../../../support/gate.ts'
import { createNextApp, type NextAppOptions } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

/** `elementByCss(selector).text()`: waits for the first visible match, then reads once. */
async function visibleText(browser: Browser, selector: string) {
  const element = browser.locator(`${selector}:visible`).first()
  await element.waitFor({ timeout: 5_000 })
  return element.textContent()
}

export function registerCachedNavigationsSyncIoTests({
  source,
  hostEnv,
}: Pick<NextAppOptions, 'source' | 'hostEnv'>) {
  test.describe('cached-navigations-sync-io', { skip: forceGate('prod') }, () => {
    const next = createNextApp({ source, hostEnv })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    async function cliOutputFromHere() {
      const outputIndex = (await next.get<string>('cliOutput')).length
      return async () => (await next.get<string>('cliOutput')).slice(outputIndex)
    }

    async function startBrowser(browser: Browser) {
      let page: LivePage | undefined
      const startDate = Date.now()
      await openPage(browser, next, '/', {
        async beforePageLoad(browserPage) {
          page = browserPage
          await page.clock.install()
          await page.clock.setFixedTime(startDate)
        },
      })
      if (!page) {
        throw new Error('The browser page was not initialized')
      }

      const act = createRouterAct(page)
      await act(
        async () => {
          await browser.locator('#enable-sync-io').click()
        },
        { includes: 'Sync IO enabled' }
      )
      expect(await visibleText(browser, '#sync-io-status')).toBe('Sync IO enabled')

      async function navigate(href: string) {
        await browser.locator(`input[data-link-accordion="${href}"]:visible`).first().click()
        await browser.locator(`a[href="${href}"]:visible`).first().click()
      }

      return { page, act, startDate, navigate }
    }

    // These routes use Partial Prefetching, so their navigations embed a runtime
    // prefetch.
    for (const { pathname, description } of [
      {
        pathname: '/partial-uncached-time',
        description: 'does not reuse uncached time',
      },
      {
        pathname: '/delayed-sync-io',
        description: 'reuses content before synchronous IO',
      },
    ]) {
      for (const source of ['dynamic RSC', 'initial HTML']) {
        test(`${description} from ${source}`, async ({ browser }) => {
          const getCliOutput = await cliOutputFromHere()
          const { page, act, startDate, navigate } = await startBrowser(browser)

          if (source === 'dynamic RSC') {
            await act(() => navigate(pathname), {
              includes: 'Dynamic content',
            })
          } else {
            const response = await page.goto(next.url + pathname)
            expect(response?.status()).toBe(200)
            expect(await response?.text()).toContain('Uncached time:')
          }

          // These routes opt into Partial Prefetching, even without the global
          // config, so the sync IO in their embedded runtime prefetch is logged.
          const syncIOErrorText = `Route "${pathname}": Next.js encountered the unstable value \`Date.now()\` while prerendering`
          // No CLI logs in deploy
          if (!(await gate(next, 'deploy'))) {
            expect(await getCliOutput()).toContain(syncIOErrorText)
          }

          const timestamp = await visibleText(browser, '#timestamp')
          expect(timestamp).toMatch(/^Uncached time: \d+$/)
          await browser.evaluate('window.navigationMarker = "same document"')

          await act(() => navigate('/hub-b'), { includes: 'Hub B' })
          expect(await visibleText(browser, 'h1')).toBe('Hub B')
          await page.clock.setFixedTime(startDate + 60_000)

          await act(async () => {
            await act(() => navigate(pathname), {
              includes: 'Dynamic content',
              block: true,
            })

            const content = await visibleText(browser, 'main')
            expect(content).not.toContain('Uncached time:')
            expect(content).not.toContain('Dynamic content')
            if (pathname === '/delayed-sync-io') {
              expect(content).toContain('Content before sync IO')
            }
            expect(await browser.evaluate('window.navigationMarker')).toBe('same document')
          })

          expect(await visibleText(browser, '#timestamp')).not.toBe(timestamp)
          expect(await visibleText(browser, 'main')).toContain('Dynamic content')
          expect(await browser.evaluate('window.navigationMarker')).toBe('same document')
        })
      }
    }

    // In Partial Prefetching, `prefetch={true}` is no longer a full prefetch that includes uncached data.
    test('finishes a full prefetch after synchronous IO interrupts its static stage', async ({
      browser,
    }) => {
      await expectGateLazy(next, '!partialPrefetchingGlobal')
      const getCliOutput = await cliOutputFromHere()
      const { act, navigate } = await startBrowser(browser)
      await act(() => navigate('/uncached-time'), { includes: 'Dynamic content' })
      // This route doesn't opt into Partial Prefetching, so its navigation has no
      // embedded runtime prefetch and nothing is logged: Cached Navigations are
      // something the user didn't opt into.
      // No CLI logs in deploy
      if (!(await gate(next, 'deploy'))) {
        expect(await getCliOutput()).not.toContain(
          'Route "/uncached-time": Next.js encountered the unstable value `Date.now()` while prerendering'
        )
      }
      const timestamp = await visibleText(browser, '#timestamp')
      expect(timestamp).toMatch(/^Uncached time: \d+$/)
      await browser.evaluate('window.navigationMarker = "same document"')

      await act(() => navigate('/hub-b'), { includes: 'Hub B' })
      await act(
        async () => {
          await browser.evaluate('window.next.router.refresh()')
        },
        { includes: 'Hub B' }
      )

      // Refresh clears segment data and BFCache but retains the route tree. The
      // full prefetch must fetch new data without a cold static tree prerender.
      const href = '/uncached-time#prefetch-true'
      await act(
        async () => {
          await browser.locator(`input[data-link-accordion="${href}"]:visible`).first().click()
        },
        { includes: 'Dynamic content' }
      )

      await act(async () => {
        await browser.locator(`a[href="${href}"]:visible`).first().click()
      }, 'no-requests')
      expect(await visibleText(browser, '#timestamp')).not.toBe(timestamp)
      expect(await visibleText(browser, 'main')).toContain('Dynamic content')
      expect(await browser.evaluate('window.navigationMarker')).toBe('same document')
    })
  })
}
