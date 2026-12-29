import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { NextInstance } from '../../../../../test/lib/e2e-utils/index.ts'
import {
  createNextApp,
  fileRef,
  isNextDev,
  type NextAppOptions,
} from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import {
  expectInlineSnapshot,
  loadRepoHelper,
  overlay,
  overlayBrowser,
} from '../../../../support/overlay.ts'

const { createGetInstantInsight } = await loadRepoHelper<
  typeof import('../../../../../test/lib/e2e-utils/instant-validation.ts')
>('test/lib/e2e-utils/instant-validation.ts')

export function registerInstantValidationStaticShellsTests({
  source,
  hostEnv,
}: Pick<NextAppOptions, 'source' | 'hostEnv'>) {
  test.describe('instant validation - opting out of static shells', () => {
    const next = createNextApp({ source, hostEnv, setup: { files: fileRef('fixtures/valid') } })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    // NOTE: if something's wrong in build, we'll fail before any tests run.
    // Visiting the pages is mostly just a sanity check.

    test('does not require a static shell if a root layouts is configured as blocking', async ({
      browser,
    }) => {
      await openPage(browser, next, '/blocking-root-layout')
      await browser.locator('main').waitFor({ timeout: 5_000 })
      if (isNextDev) await overlay(browser).waitForNoErrorToast()
    })
    test('does not require a static shell if a layout is configured as blocking', async ({
      browser,
    }) => {
      await openPage(browser, next, '/blocking-layout')
      await browser.locator('main').waitFor({ timeout: 5_000 })
      if (isNextDev) await overlay(browser).waitForNoErrorToast()
    })
    test('does not require a static shell if a page is configured as blocking', async ({
      browser,
    }) => {
      await openPage(browser, next, '/blocking-page')
      await browser.locator('main').waitFor({ timeout: 5_000 })
      if (isNextDev) await overlay(browser).waitForNoErrorToast()
    })
  })

  test.describe('instant validation', () => {
    test.describe('requires a static shell if a below a static layout page is configured as blocking', () => {
      const next = createNextApp({
        source,
        hostEnv,
        setup: {
          files: fileRef('fixtures/invalid-blocking-page-below-static'),
          skipStart: true,
          env: { NEXT_TEST_LOG_VALIDATION: '1' },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      let currentCliOutputIndex = 0
      test.beforeEach(async () => {
        currentCliOutputIndex = (await next.get<string>('cliOutput')).length
      })

      function getCliOutputSinceMark(): string {
        if (next.cliOutput.length < currentCliOutputIndex) {
          currentCliOutputIndex = 0
        }
        return next.cliOutput.slice(currentCliOutputIndex)
      }

      const getInstantInsight = createGetInstantInsight(
        getCliOutputSinceMark,
        next as unknown as NextInstance
      )

      if (isNextDev) {
        test.beforeAll(() => next.call('start'))
        test('errors in dev', async ({ browser }) => {
          await openPage(browser, next, '/blocking-page-below-static')
          await browser.locator('main').waitFor({ timeout: 5_000 })
          await expectInlineSnapshot(
            await getInstantInsight(overlayBrowser(browser)),
            `
         {
           "description": "Next.js encountered uncached data during prerendering.",
           "environmentLabel": "Server",
           "label": "Blocking Route",
           "source": "app/blocking-page-below-static/page.tsx (6:19) @ Page
         > 6 |   await connection()
             |                   ^",
           "stack": [
             "Page app/blocking-page-below-static/page.tsx (6:19)",
           ],
         }
        `
          )
        })
      } else {
        test('errors during build', async () => {
          const startError = await next.call('start').then(
            () => undefined,
            (error: Error) => error
          )
          expect(startError).toBeDefined()
          expect(await next.get<string>('cliOutput')).toContain('during prerendering')
        })
      }
    })
  })
}
