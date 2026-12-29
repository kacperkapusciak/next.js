// Ported from test/e2e/build-indicator/test/index.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const source = 'test/e2e/build-indicator/test/index.test.ts'

const installCheckVisible = (browser: Browser) => {
  return browser.evaluate(`(function() {
      window.checkInterval = setInterval(function() {
      const root = document.querySelector('nextjs-portal').shadowRoot;
      const statusElement = root.querySelector('[data-indicator-status]')
      const badge = root.querySelector('[data-next-badge]')
      const status = badge ? badge.getAttribute('data-status') : null

      // Check if we're showing any build/compile status
      window.showedBuilder = window.showedBuilder || (
        statusElement !== null || (status && status !== 'none')
      )
      if (window.showedBuilder) clearInterval(window.checkInterval)
    }, 5)
    return null
  })()`)
}

test.describe('Build Activity Indicator', () => {
  test.describe(
    'Invalid position config',
    {
      skip:
        process.env.NEXT_TEST_MODE === 'deploy' &&
        'fails a local build on purpose and asserts its CLI diagnostics',
    },
    () => {
      const next = createNextApp({
        source,
        setup: {
          files: fileRef('..'),
          skipStart: true,
          nextConfig: {
            devIndicators: {
              // Intentionally invalid position to test error
              position: 'ttop-leff',
            },
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should validate position config', async () => {
        if (isNextDev) {
          try {
            await next.call('start')
          } catch (err) {
            // The host's message continues with the stack and the app's output.
            expect((err as Error).message.split('\n')[0]).toBe(
              'Error: next dev exited unexpectedly with code/signal 1'
            )
          }
        } else {
          const result = await next.call<{ exitCode: number | string | null }>('build')
          expect(result.exitCode).toBe(1)
        }

        await expect
          .poll(() => next.get<string>('cliOutput'), { timeout: 3_000 })
          .toContain(
            `Invalid "devIndicator.position" provided, expected one of top-left, top-right, bottom-left, bottom-right, received ttop-leff`
          )
      })
    }
  )

  if (isNextDev) {
    // A 400 ms delay was introduced to avoid flashing the indicator for fast
    // builds. A simple test app like this usually compiles much faster, so we
    // skip this test for now, until we find a better way to test the indicator.
    test.describe('build indicator', { skip: 'the source skips it: the build is too fast' }, () => {
      for (const pagesOrApp of ['pages', 'app']) {
        test.describe(`Enabled - (${pagesOrApp})`, () => {
          const next = createNextApp({ source, setup: { files: fileRef('..') } })
          test.beforeAll(() => next.start())
          test.afterAll(() => next.stop())

          test('Shows the build indicator when a page is built during navigation', async ({
            browser,
          }) => {
            await openPage(browser, next, pagesOrApp === 'pages' ? '/' : '/app')
            await installCheckVisible(browser)
            await browser.locator('#to-a').click()
            await expect
              .poll(() => browser.evaluate('window.showedBuilder'), { timeout: 3_000 })
              .toBe(true)
          })

          test('Shows build indicator when page is built from modifying', async ({ browser }) => {
            await openPage(browser, next, pagesOrApp === 'pages' ? '/b' : '/app/b')
            await installCheckVisible(browser)
            const pagePath = pagesOrApp === 'pages' ? 'pages/b.js' : 'app/app/b/page.js'

            await next.patchFile(pagePath, (content) => content!.replace('b', 'c'))

            await expect
              .poll(() => browser.evaluate('window.showedBuilder'), { timeout: 3_000 })
              .toBe(true)
          })
        })
      }
    })
  }
})
