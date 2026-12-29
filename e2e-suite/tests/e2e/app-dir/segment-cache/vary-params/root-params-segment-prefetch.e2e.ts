// Ported from test/e2e/app-dir/segment-cache/vary-params/root-params-segment-prefetch.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createRouterAct, type RouterAct } from '../../../../../support/router-act.ts'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { element } from '../../element.util.ts'

test.describe(
  'segment cache - root params segment prefetch',
  { skip: isNextDev && 'prefetching is disabled in dev mode' },
  () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/segment-cache/vary-params/root-params-segment-prefetch.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('does not encode root param placeholders in segment-prefetch responses', async ({
      browser,
    }) => {
      let act!: RouterAct
      const segmentPrefetchBodies: Array<Promise<string>> = []
      await openPage(browser, next, '/root-params', {
        beforePageLoad(page) {
          act = createRouterAct(page)
          page.on('response', (response) => {
            const request = response.request()
            if (request.headers()['next-router-segment-prefetch']) {
              segmentPrefetchBodies.push(response.text().catch(() => ''))
            }
          })
        },
      })

      await act(
        async () => {
          const toggle = await element(browser, 'input[data-link-accordion="/aaa"]')
          await toggle.click()
        },
        { includes: 'Root param page content - param: aaa' }
      )

      await act(
        async () => {
          const toggle = await element(browser, 'input[data-link-accordion="/bbb"]')
          await toggle.click()
        },
        { includes: 'Root param page content - param: bbb' }
      )

      const settledSegmentPrefetchBodies = await Promise.all(segmentPrefetchBodies)

      expect(settledSegmentPrefetchBodies.length).toBeGreaterThan(0)
      expect(settledSegmentPrefetchBodies.some((body) => body.includes('%5BrootParam%5D'))).toBe(
        false
      )
    })
  }
)
