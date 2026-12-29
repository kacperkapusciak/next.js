// Ported from test/e2e/app-dir/app/useReportWebVitals.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('useReportWebVitals hook', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app/useReportWebVitals.test.ts',
    setup: {
      env: {},
      dependencies: {
        nanoid: '4.0.1',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Analytics events are only sent in production
  test('should send web-vitals', async ({ browser }) => {
    await fetch(next.url + '/report-web-vitals')

    const events: Array<Record<string, string>> = []
    await browser.route('https://example.vercel.sh/vitals', async (route) => {
      events.push(Object.fromEntries(new URLSearchParams(route.request.postData ?? '')))
      await route.fulfill({})
    })
    await openPage(browser, next, '/report-web-vitals')

    // Refresh will report another set of navigation metrics.
    await browser.reload()

    // Exercise the interaction reporting path.
    await browser.locator('#btn').click({ timeout: 5_000 })

    // Make sure all registered events in performance-relayer has fired
    await expect.poll(() => events.length, { timeout: 3_000 }).toBeGreaterThanOrEqual(4)
    expect(events.map((event) => event.name)).not.toContain('FID')
    expect(events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          navigationURL: expect.stringMatching(/\/report-web-vitals$/),
        }),
      ])
    )
  })
})
