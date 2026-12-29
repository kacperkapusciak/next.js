// Ported from test/e2e/app-dir/optimistic-routing-parallel-catchall-prefetch-loop/optimistic-routing-parallel-catchall-prefetch-loop.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

test.describe(
  'optimistic-routing-parallel-catchall-prefetch-loop',
  { skip: isNextDev && 'route prediction is only used in production builds' },
  () => {
    const next = createNextApp({
      source:
        'test/e2e/app-dir/optimistic-routing-parallel-catchall-prefetch-loop/optimistic-routing-parallel-catchall-prefetch-loop.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const MAX_RSC_REQUESTS_PER_PATH = 25

    test('does not reuse stale params from active parallel catch-all slots', async ({
      browser,
    }) => {
      let act!: ReturnType<typeof createRouterAct>
      const rscRequestCounts = new Map<string, number>()
      let excessRequests: string | null = null
      let rejectOnExcess!: (error: Error) => void
      const excessDetected = new Promise<never>((_, reject) => {
        rejectOnExcess = reject
      })
      excessDetected.catch(() => {})

      async function actExpectingToSettle<T>(
        scope: () => Promise<T> | T,
        config?: Parameters<typeof act>[1]
      ): Promise<unknown> {
        const actPromise = act(scope, config)
        actPromise.catch(() => {})
        return Promise.race([actPromise, excessDetected])
      }

      await openPage(browser, next, '/dashboard', {
        beforePageLoad(page) {
          act = createRouterAct(page)
          page.on('request', (request) => {
            if (request.headers().rsc === undefined) {
              return
            }
            const pathname = new URL(request.url()).pathname
            const count = (rscRequestCounts.get(pathname) ?? 0) + 1
            rscRequestCounts.set(pathname, count)
            if (count > MAX_RSC_REQUESTS_PER_PATH && excessRequests === null) {
              excessRequests =
                `Observed more than ${MAX_RSC_REQUESTS_PER_PATH} RSC requests ` + `for ${pathname}`
              rejectOnExcess(new Error(`Prefetch livelock detected: ${excessRequests}`))
            }
          })
        },
      })

      await browser.locator('#dashboard-heading').first().waitFor({ timeout: 5_000 })
      await expect(browser.locator('#dashboard-heading').first()).toHaveText('Dashboard')

      await actExpectingToSettle(async () => {
        for (const id of ['alpha', 'beta', 'gamma', 'delta', 'epsilon']) {
          for (const href of [`/projects/${id}`, `/projects/${id}/edit`]) {
            await browser
              .locator(`input[data-link-accordion="${href}"]`)
              .first()
              .click({ timeout: 5_000 })
          }
        }
      })
      expect(excessRequests).toBeNull()

      await actExpectingToSettle(async () => {
        await browser.locator('a[href="/projects/beta/edit"]').first().click({ timeout: 5_000 })
      })
      await browser.locator('#edit-heading').first().waitFor({ timeout: 5_000 })
      await expect(browser.locator('#edit-heading').first()).toHaveText('Edit project beta')
      await browser.locator('#header-slot').first().waitFor({ timeout: 5_000 })
      await expect(browser.locator('#header-slot').first()).toHaveText('Header projects/beta/edit')
      await browser.locator('#secondary-slot').first().waitFor({ timeout: 5_000 })
      await expect(browser.locator('#secondary-slot').first()).toHaveText(
        'Secondary projects/beta/edit'
      )
      expect(excessRequests).toBeNull()
    })
  }
)
