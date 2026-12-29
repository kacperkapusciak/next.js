// The body of test/e2e/app-dir/actions/app-action-size-limit-multipart-success.test.ts, for its variants.
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { NextAppOptions } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper, overlayBrowser } from '../../../../support/overlay.ts'
import { accountForOverhead, isNextDeploy } from './app-action.util.ts'
import { setupSizeLimitApp } from './app-action-variants.util.ts'

const { createRequestTracker } = await loadRepoHelper<
  typeof import('../../../../../test/lib/e2e-utils/request-tracker.ts')
>('test/lib/e2e-utils/request-tracker.ts')

export function registerMultipartSuccessTests(app: NextAppOptions) {
  test.describe('app-dir action size limit invalid config', () => {
    const { next, logs } = setupSizeLimitApp(app)

    test.describe('should respect the size set in serverActions.bodySizeLimit for multipart fetch actions', () => {
      test.beforeEach(async () => {
        await next.call('start')
      })

      test('should not error for requests that stay below the size limit', async ({ browser }) => {
        await openPage(browser, next, '/form')
        const requestTracker = createRequestTracker(overlayBrowser(browser))

        const [, actionResponse] = await requestTracker.captureResponse(
          () => browser.locator('#size-1mb').click(),
          { request: { method: 'POST', pathname: '/form' } }
        )
        expect(actionResponse.status()).toBe(200)
        expect(await actionResponse.request().headerValue('content-type')).toMatch(
          /^multipart\/form-data/
        )

        if (!isNextDeploy) {
          await expect
            .poll(() => logs, { timeout: 3_000 })
            .toContain(expect.stringContaining(`size = ${accountForOverhead(1)}`))
          expect(logs).not.toContain(expect.stringContaining('Body exceeded 2mb limit'))
        }
      })

      test('should not error for requests that are at the size limit', async ({ browser }) => {
        await openPage(browser, next, '/form')
        const requestTracker = createRequestTracker(overlayBrowser(browser))

        const [, actionResponse] = await requestTracker.captureResponse(
          () => browser.locator('#size-2mb').click(),
          { request: { method: 'POST', pathname: '/form' } }
        )
        expect(actionResponse.status()).toBe(200)
        expect(await actionResponse.request().headerValue('content-type')).toMatch(
          /^multipart\/form-data/
        )

        if (!isNextDeploy) {
          await expect
            .poll(() => logs, { timeout: 3_000 })
            .toContain(expect.stringContaining(`size = ${accountForOverhead(2)}`))
          expect(logs).not.toContain(expect.stringContaining('Body exceeded 2mb limit'))
        }
      })
    })
  })
}
