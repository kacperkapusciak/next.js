// Ported from test/e2e/app-dir/next-image-events/next-image-events.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

const errorsSince = (logs: Awaited<ReturnType<typeof browserLogs>>, index: number) =>
  logs.slice(index).filter(({ source }) => source === 'error')

/** Waits for exactly these errors after `index`, and returns the index of the next log. */
async function expectErrors(browser: Browser, index: number, messages: string[]) {
  let nextIndex = index
  await expect(async () => {
    const logs = await browserLogs(browser)
    expect(errorsSince(logs, index)).toEqual(
      messages.map((message) => ({ source: 'error', message }))
    )
    nextIndex = logs.length
  }).toPass({ timeout: 3_000, intervals: [500] })
  return nextIndex
}

test.describe('next-image-events', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/next-image-events/next-image-events.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not call onLoad multiple times', async ({ browser }) => {
    const imageRequests: string[] = []
    await openPage(browser, next, '/fulfilled', {
      recordLogs: true,
      beforePageLoad(page) {
        page.on('request', (request) => {
          if (request.resourceType() === 'image') {
            imageRequests.push(request.url())
          }
        })
      },
    })

    let logsIdx = await expectErrors(browser, 0, ['hydrated image load'])
    expect(imageRequests).toEqual([expect.stringContaining('test')])
    imageRequests.length = 0

    await browser.locator(':text("Show Client image")').click()

    logsIdx = await expectErrors(browser, logsIdx, ['client rendered image load'])
    expect(imageRequests).toEqual([expect.stringContaining('test')])
    imageRequests.length = 0

    await browser.locator(':text("rerender Page")').click()

    expect(errorsSince(await browserLogs(browser), logsIdx)).toEqual([])
    expect(imageRequests).toEqual([])
  })

  test('should not infinitely retry on error', async ({ browser }) => {
    const nextImageRequests: string[] = []
    await openPage(browser, next, '/rejected', {
      recordLogs: true,
      async beforePageLoad(page) {
        // We're manually aborting here to simulate an error before React hydrates.
        // A real request might settle too late to test this behavior reliably.
        // Especially in dev, requests (even if warm) may take longer than hydration.
        await page.route(/\/will-never-exist\.png|\/still-doesnt-exist\.png/, (route) => {
          nextImageRequests.push(route.request().url())
          return route.abort()
        })
      },
    })

    let logsIdx = await expectErrors(browser, 0, [
      'Failed to load resource: net::ERR_FAILED',
      // Next.js retries once to trigger onError on SSRed, settled images.
      // If this test fails, we'll either hydrated faster than the request settled,
      // or dropped the retrying behavior of next/image
      'Failed to load resource: net::ERR_FAILED',
      'hydrated image error',
    ])
    expect(nextImageRequests).toEqual([
      expect.stringContaining('will-never-exist'),
      // Next.js retries once to trigger onError on SSRed, settled images.
      // If this test fails, we'll either hydrated faster than the request settled,
      // or dropped the retrying behavior of next/image
      expect.stringContaining('will-never-exist'),
    ])
    nextImageRequests.length = 0

    await browser.locator(':text("Show Client image")').click()

    logsIdx = await expectErrors(browser, logsIdx, [
      'Failed to load resource: net::ERR_FAILED',
      'client rendered image error',
    ])
    expect(nextImageRequests).toEqual([expect.stringContaining('still-doesnt-exist')])
    nextImageRequests.length = 0

    await browser.locator(':text("rerender Page")').click()

    expect(errorsSince(await browserLogs(browser), logsIdx)).toEqual([])
    expect(nextImageRequests).toEqual([])
  })
})
