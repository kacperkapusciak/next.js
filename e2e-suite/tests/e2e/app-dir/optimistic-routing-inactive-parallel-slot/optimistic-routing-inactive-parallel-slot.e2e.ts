// Ported from test/e2e/app-dir/optimistic-routing-inactive-parallel-slot/optimistic-routing-inactive-parallel-slot.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

test.describe(
  'optimistic-routing-inactive-parallel-slot',
  { skip: isNextDev && 'route prediction is only used in production builds' },
  () => {
    const next = createNextApp({
      source:
        'test/e2e/app-dir/optimistic-routing-inactive-parallel-slot/optimistic-routing-inactive-parallel-slot.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('predicts a route whose parallel slot renders default', async ({ browser }) => {
      let act!: ReturnType<typeof createRouterAct>
      const navigationRequests = new Map<string, number>()
      const navigationRouterStates = new Map<string, string>()
      await openPage(browser, next, '/a', {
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
      await browser.locator('#sidebar').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#sidebar')).toHaveText('Sidebar a')

      // Learn the /b/[id] route. @sidebar has no match, so the route has a
      // default segment in that slot, and the client keeps showing 'a'.
      await act(async () => {
        await browser.locator('#go-b-1').click({ timeout: 5_000 })
      })
      await browser.locator('#heading').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#heading')).toHaveText('Page b 1')
      await browser.locator('#sidebar').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#sidebar')).toHaveText('Sidebar a')

      await act(async () => {
        await browser.locator('#go-c').click({ timeout: 5_000 })
      })
      await browser.locator('#sidebar').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#sidebar')).toHaveText('Sidebar c')

      await act(async () => {
        await browser.locator('#go-b-2').click({ timeout: 5_000 })
      })
      await browser.locator('#heading').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#heading')).toHaveText('Page b 2')
      // The default slot keeps the segment that's active now.
      await browser.locator('#sidebar').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#sidebar')).toHaveText('Sidebar c')
      expect(navigationRequests.get('/b/2')).toBe(1)
      // The navigation request is sent with the predicted route tree, not the
      // current one.
      expect(navigationRouterStates.get('/b/2')).toContain('["id","2","d"')
    })
  }
)
