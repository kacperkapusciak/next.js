// Ported from test/e2e/app-dir/missing-suspense-with-csr-bailout/missing-suspense-with-browser-bailout.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

const source =
  'test/e2e/app-dir/missing-suspense-with-csr-bailout/missing-suspense-with-browser-bailout.test.ts'

const hostEnv = { TEST_REACT_BROWSER_BAILOUT: '1' }

test.describe(
  'missing-suspense-with-csr-bailout',
  { skip: isNextDev && 'skip test for development mode' },
  () => {
    const files = {
      'next.config.js': fileRef('next.config.js'),
      'app/layout.js': fileRef('app/layout.js'),
      'app/dynamic': fileRef('app/dynamic'),
    }
    // The browser-bailout variant imports this suite with the flag enabled.
    // Forward it explicitly so remote builds use the same configuration.
    const env = {
      TEST_REACT_BROWSER_BAILOUT: '1',
    }

    const isCacheComponentsEnabled = process.env.__NEXT_CACHE_COMPONENTS === 'true'

    test.describe('useSearchParams', () => {
      const message = isCacheComponentsEnabled
        ? 'https://nextjs.org/docs/messages/blocking-prerender-client-hook'
        : `useSearchParams() should be wrapped in a suspense boundary at page "/".`

      test.describe('without Suspense', () => {
        const next = createNextApp({
          source,
          hostEnv,
          setup: {
            files: {
              ...files,
              'app/page.js': fileRef('app/page.js'),
            },
            env,
            skipStart: true,
          },
        })
        test.beforeAll(() => next.start())
        test.afterAll(() => next.stop())

        test('should fail build if useSearchParams is not wrapped in a suspense boundary', async () => {
          const error = await next.call('start').then(
            () => undefined,
            (reason: Error) => reason
          )
          expect(error).toBeDefined()
          const cliOutput = await next.get<string>('cliOutput')
          expect(cliOutput).toContain(message)
          expect(cliOutput).not.toContain(
            'The server render could not complete because client rendering was requested outside a Suspense boundary'
          )
          // Can show the trace where the searchParams hook is used
          // TODO: This path is different for Turbopack. Builds need to have sourcemaps support.
          if (!process.env.IS_TURBOPACK_TEST) {
            expect(cliOutput).toMatch(/at.*server[\\/]app[\\/]page.js/)
          }
        })
      })

      test.describe('with Suspense', () => {
        const next = createNextApp({
          source,
          hostEnv,
          setup: {
            files: {
              ...files,
              'app/layout.js': fileRef('app/layout-suspense.js'),
              'app/page.js': fileRef('app/page.js'),
            },
            env,
          },
        })
        test.beforeAll(() => next.start())
        test.afterAll(() => next.stop())

        test('should pass build if useSearchParams is wrapped in a suspense boundary', async () => {
          expect(await next.get<string>('cliOutput')).not.toContain(message)
        })
      })
    })

    test.describe('next/dynamic', () => {
      const next = createNextApp({ source, hostEnv, setup: { files, env } })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('does not emit errors related to bailing out of client side rendering', async ({
        browser,
      }) => {
        await openPage(browser, next, '/dynamic', {
          pushErrorAsConsoleLog: true,
        })

        await browser.locator('#dynamic').waitFor({ timeout: 10_000 })

        expect(await browserLogs(browser)).not.toContain(
          expect.objectContaining({
            source: 'error',
          })
        )
      })
    })
  }
)
