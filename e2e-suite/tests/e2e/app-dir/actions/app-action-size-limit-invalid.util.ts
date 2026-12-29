// The body of test/e2e/app-dir/actions/app-action-size-limit-invalid.test.ts, for its variants.
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { isNextDev, type NextApp, type NextAppOptions } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper, overlayBrowser } from '../../../../support/overlay.ts'
import { accountForOverhead, isNextDeploy, isNextStart, text } from './app-action.util.ts'
import { setupSizeLimitApp } from './app-action-variants.util.ts'

const { createRequestTracker } = await loadRepoHelper<
  typeof import('../../../../../test/lib/e2e-utils/request-tracker.ts')
>('test/lib/e2e-utils/request-tracker.ts')

const CONFIG_ERROR =
  'Server Actions Size Limit must be a valid number or filesize format larger than 1MB'

export function registerSizeLimitInvalidTests(app: NextAppOptions) {
  test.describe('app-dir action size limit invalid config', () => {
    const { next, logs } = setupSizeLimitApp(app)

    if (isNextStart) {
      test('should error if serverActions.bodySizeLimit config is a negative number', async () => {
        await using _ = await patchFileWithCleanup(
          next,
          'next.config.js',
          `
      module.exports = {
        experimental: {
          serverActions: { bodySizeLimit: -3000 },
        },
      }
      `
        )
        try {
          await next.call('start')
        } catch {}
        expect(await next.get<string>('cliOutput')).toContain(CONFIG_ERROR)
      })

      test('should error if serverActions.bodySizeLimit config is invalid', async () => {
        await using _ = await patchFileWithCleanup(
          next,
          'next.config.js',
          `
      module.exports = {
        experimental: {
          serverActions: { bodySizeLimit: 'testmb' },
        },
      }
      `
        )
        try {
          await next.call('start')
        } catch {}
        expect(await next.get<string>('cliOutput')).toContain(CONFIG_ERROR)
      })

      test('should error if serverActions.bodySizeLimit config is a negative size', async () => {
        await using _ = await patchFileWithCleanup(
          next,
          'next.config.js',
          `
      module.exports = {
        experimental: {
          serverActions: { bodySizeLimit: '-3000mb' },
        },
      }
      `
        )
        try {
          await next.call('start')
        } catch {}
        expect(await next.get<string>('cliOutput')).toContain(CONFIG_ERROR)
      })
    }

    test.describe('should respect the size set in serverActions.bodySizeLimit for plaintext fetch actions', () => {
      test.beforeEach(async () => {
        await next.call('start')
      })

      test('should not error for requests that stay below the size limit', async ({ browser }) => {
        await openPage(browser, next, '/file')
        const requestTracker = createRequestTracker(overlayBrowser(browser))

        // below the limit: ok
        const [, actionResponse] = await requestTracker.captureResponse(
          () => browser.locator('#size-1mb').click(),
          { request: { method: 'POST', pathname: '/file' } }
        )
        expect(actionResponse.status()).toBe(200)
        expect(await actionResponse.request().headerValue('content-type')).toMatch(/^text\/plain/)

        if (!isNextDeploy) {
          await expect
            .poll(() => logs, { timeout: 3_000 })
            .toContain(expect.stringContaining(`size = ${accountForOverhead(1)}`))
          expect(logs).not.toContain(expect.stringContaining('Body exceeded 2mb limit'))
        }
      })

      test('should error for requests that exceed the size limit', async ({ browser }) => {
        await openPage(browser, next, '/file')
        const requestTracker = createRequestTracker(overlayBrowser(browser))

        const [, actionResponse] = await requestTracker.captureResponse(
          () => browser.locator('#size-3mb').click(),
          { request: { method: 'POST', pathname: '/file' } }
        )
        expect(actionResponse.status()).toBe(500) // TODO: 413?
        expect(await actionResponse.request().headerValue('content-type')).toMatch(/^text\/plain/)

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
    })
  })
}

async function patchFileWithCleanup(
  next: NextApp,
  filename: string,
  contents: string
): Promise<AsyncDisposable> {
  const originalFile = (await next.call<boolean>('hasFile', filename))
    ? await next.call<string>('readFile', filename)
    : null
  await next.patchFile(filename, contents)
  return {
    async [Symbol.asyncDispose]() {
      if (originalFile === null) {
        await next.call('deleteFile', filename)
      } else {
        await next.patchFile(filename, originalFile)
      }
    },
  }
}
