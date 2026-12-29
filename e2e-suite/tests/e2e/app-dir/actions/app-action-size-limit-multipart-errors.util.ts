// The body of test/e2e/app-dir/actions/app-action-size-limit-multipart-errors.test.ts, for its variants.
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { isNextDev, type NextAppOptions } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper, overlayBrowser } from '../../../../support/overlay.ts'
import { isNextDeploy, text } from './app-action.util.ts'
import { setupSizeLimitApp } from './app-action-variants.util.ts'

const { createRequestTracker } = await loadRepoHelper<
  typeof import('../../../../../test/lib/e2e-utils/request-tracker.ts')
>('test/lib/e2e-utils/request-tracker.ts')

export function registerMultipartErrorTests(app: NextAppOptions) {
  test.describe('app-dir action size limit invalid config', () => {
    const { next, logs } = setupSizeLimitApp(app)

    test.describe('should respect the size set in serverActions.bodySizeLimit for multipart fetch actions', () => {
      test.beforeEach(async () => {
        await next.call('start')
      })

      test('should error for requests that exceed the size limit', async ({ browser }) => {
        await openPage(browser, next, '/form')
        const requestTracker = createRequestTracker(overlayBrowser(browser))

        const [, actionResponse] = await requestTracker.captureResponse(
          () => browser.locator('#size-3mb').click(),
          { request: { method: 'POST', pathname: '/form' } }
        )
        expect(actionResponse.status()).toBe(500) // TODO: 413?
        expect(await actionResponse.request().headerValue('content-type')).toMatch(
          /^multipart\/form-data/
        )

        // The error should have been returned to the client and thrown, triggering the nearest error boundary.
        expect(await text(browser, '#error')).toBe('Something went wrong!')

        if (!isNextDeploy) {
          await expect(async () => {
            expect(logs).toContain(
              expect.stringMatching(
                isNextDev
                  ? 'Error: Body exceeded 2mb limit'
                  : // Minified ApiError class name
                    /\w+ \[Error\]: Body exceeded 2mb limit/
              )
            )
            expect(logs).toContain(
              expect.stringContaining('To configure the body size limit for Server Actions, see')
            )
          }).toPass({ timeout: 3_000 })
          expect(logs).not.toContain(expect.stringMatching(/^size = /))
        }
      })

      test('should error for requests that exceed the size limit in Edge runtime', async ({
        browser,
      }) => {
        await openPage(browser, next, '/form-edge')
        const requestTracker = createRequestTracker(overlayBrowser(browser))

        const [, actionResponse] = await requestTracker.captureResponse(
          () => browser.locator('#size-3mb').click(),
          { request: { method: 'POST', pathname: '/form-edge' } }
        )
        expect(actionResponse.status()).toBe(500) // TODO: 413?
        expect(await actionResponse.request().headerValue('content-type')).toMatch(
          /^multipart\/form-data/
        )

        // The error should have been returned to the client and thrown, triggering the nearest error boundary.
        expect(await text(browser, '#error')).toBe('Something went wrong!')

        if (!isNextDeploy) {
          await expect(async () => {
            expect(logs).toContain(expect.stringContaining('Error: Body exceeded 2mb limit'))
            expect(logs).toContain(
              expect.stringContaining('To configure the body size limit for Server Actions, see')
            )
          }).toPass({ timeout: 3_000 })
          expect(logs).not.toContain(expect.stringMatching(/^size = /))
        }
      })
    })
  })
}
