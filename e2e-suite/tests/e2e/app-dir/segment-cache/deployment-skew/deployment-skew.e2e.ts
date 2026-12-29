// Ported from test/e2e/app-dir/segment-cache/deployment-skew/deployment-skew.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../../support/live-page.ts'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { element } from '../segment-cache.util.ts'

test.describe('segment cache (deployment skew)', () => {
  if (isNextDev) {
    test('should not run during dev', () => {})
    return
  }

  const next = createNextApp({
    source: 'test/e2e/app-dir/segment-cache/deployment-skew/deployment-skew.test.ts',
    setup: {
      skipStart: true,
      env: {
        // rely on skew protection when deployed
        NEXT_DEPLOYMENT_ID:
          process.env.NEXT_TEST_MODE === 'deploy' ? undefined : 'test-deployment-id',
      },
      disableAutoSkewProtection: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('header with deployment id', () => {
    test.beforeAll(async () => {
      await next.call('start')
    })

    // Deployment skew is hard to properly e2e deploy test, so this just checks for the header.
    test('header is set on RSC responses', async () => {
      for (const route of ['/dynamic-page', '/static-page']) {
        await fetch(next.url + route)
        let res = await fetch(`${next.url}${route}?_rsc=`, {
          headers: { rsc: '1' },
        })

        expect(res.status).toBe(200)
        expect(res.headers.get('content-type')).toBe('text/x-component')
        expect(res.headers.get('x-nextjs-deployment-id')).toBeTruthy()
      }
    })

    test('header is set on Server Action responses', async ({ browser }) => {
      await openPage(browser, next, '/action-refresh')
      const actionResponses: Array<{
        status: number
        deploymentId: string | undefined
      }> = []
      livePage().on('response', (response) => {
        const request = response.request()
        if (request.method() === 'POST' && request.headers()['next-action']) {
          actionResponses.push({
            status: response.status(),
            deploymentId: response.headers()['x-nextjs-deployment-id'],
          })
        }
      })

      await (await element(browser, '#refresh-action-button')).click()

      await expect.poll(() => actionResponses, { timeout: 3_000 }).toHaveLength(1)
      expect(actionResponses[0].status).toBe(200)
      expect(actionResponses[0].deploymentId).toBeTruthy()
    })
  })
})
