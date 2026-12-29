// Ported from test/e2e/app-dir/rsc-redirect/rsc-redirect.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { NEXT_RSC_UNION_QUERY } from 'next/dist/client/components/app-router-headers.js'
import { waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { element } from '../element.util.ts'

const source = 'test/e2e/app-dir/rsc-redirect/rsc-redirect.test.ts'

test.describe('rsc-redirect', () => {
  const next = createNextApp({ source })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should get 307 status code for document request', async () => {
    const response = await fetch(`${next.url}/origin`, { redirect: 'manual' })
    expect(response.status).toBe(307)
  })

  test('should get 200 status code for rsc request', async () => {
    const response = await fetch(`${next.url}/origin?${NEXT_RSC_UNION_QUERY}`, {
      redirect: 'manual',
      headers: {
        rsc: '1',
      },
    })
    expect(response.status).toBe(200)
  })
})

// TODO: these tests aren't currently run at all during testing
if (process.env.NODE_ENV === 'production') {
  for (const cacheComponents of [true, false]) {
    test.describe(`rsc-redirect /old-about -> /about (cacheComponents: ${cacheComponents})`, () => {
      const next = createNextApp({
        source,
        setup: {
          overrideFiles: {
            'next.config.js': `module.exports = { experimental: { cacheComponents: ${cacheComponents}} }\n`,
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('uses prefetched, redirected URL in the navigation, as opposed to the href in the link', async ({
        browser,
      }) => {
        const networkStatuses: number[] = []
        await openPage(browser, next, '/', {
          beforePageLoad: (page) => {
            page.on('response', (response) => {
              networkStatuses.push(response.status())
            })
          },
        })
        await waitForIdleNetwork()
        // Clear network statuses before clicking to only capture responses from the click
        networkStatuses.length = 0
        await (await element(browser, 'a[href="/old-about"]')).click()
        await element(browser, '#about-page', 10_000)
        expect(networkStatuses).toContain(200)
        expect(networkStatuses).not.toContain(307)
      })
    })
  }
}
