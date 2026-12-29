// Ported from test/e2e/app-dir/instant-validation/server-errors.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { NextInstance } from '../../../../../test/lib/e2e-utils/index.ts'
import { forceGate } from '../../../../support/gate.ts'
import { isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import {
  expectInlineSnapshot,
  loadRepoHelper,
  overlay,
  overlayBrowser,
} from '../../../../support/overlay.ts'
import {
  extractBuildValidationError,
  setupInstantValidation,
  waitForValidation,
} from '../instant-validation-level-default/instant-validation-level.util.ts'

const { createRedboxSnapshot } = await loadRepoHelper<
  typeof import('../../../../../test/lib/add-redbox-matchers.ts')
>('test/lib/add-redbox-matchers.ts')

test.describe('instant validation - server errors', { skip: forceGate('!deploy') }, () => {
  if (!isNextDev && !isTurbopack) {
    test.skip('TODO: snapshot tests for webpack', () => {})
    return
  }

  const { next, getCliOutputSinceMark, prerender } = setupInstantValidation(
    'test/e2e/app-dir/instant-validation/server-errors.test.ts'
  )

  const cases = isNextDev
    ? [
        { isClientNav: false, description: 'dev - initial load' },
        { isClientNav: true, description: 'dev - client navigation' },
      ]
    : [{ isClientNav: false, description: 'build' }]

  for (const { isClientNav, description } of cases) {
    test.describe(description, () => {
      test('server error blocks children - validation suppressed', async ({ browser }) => {
        if (isNextDev) {
          const href = '/suspense-in-root/static/server-error-blocks-children'
          if (isClientNav) await navigateViaClientNav(browser, href)
          else await openPage(browser, next, href)
          await waitForValidation(await browser.url(), getCliOutputSinceMark)
          await overlay(browser).waitForRedbox()
          const errors = await createRedboxSnapshot(
            overlayBrowser(browser),
            next as unknown as NextInstance
          )
          await expectInlineSnapshot(
            errors,
            `
         {
           "description": "Server component error",
           "environmentLabel": "Server",
           "label": "Runtime Error",
           "source": "app/suspense-in-root/static/server-error-blocks-children/layout.tsx (7:9) @ ServerError
         >  7 |   throw new Error('Server component error')
              |         ^",
           "stack": [
             "ServerError app/suspense-in-root/static/server-error-blocks-children/layout.tsx (7:9)",
           ],
         }
        `
          )
        } else {
          const result = await prerender('/suspense-in-root/static/server-error-blocks-children')
          await expectInlineSnapshot(
            extractBuildValidationError(result.cliOutput),
            `
         "Error: Route "/suspense-in-root/static/server-error-blocks-children": Could not validate \`instant\` because the target segment was prevented from rendering, likely due to the following error.
             at ignore-listed frames
         Error: An error occurred while attempting to validate instant UI. This error may be preventing the validation from completing.
             at a (<anonymous>)
             at body (<anonymous>)
             at html (<anonymous>)
             at b (<anonymous>) {
           [cause]: Error: Server component error
               at c (app/suspense-in-root/static/server-error-blocks-children/layout.tsx:7:9)
              5 |
              6 | function ServerError() {
           >  7 |   throw new Error('Server component error')
                |         ^
              8 | }
              9 |
             10 | export default async function Layout({ children }: { children: ReactNode }) { {
             digest: '<error-digest>'
           }
         }
         Build-time instant validation failed for route "/suspense-in-root/static/server-error-blocks-children".
         To get a more detailed stack trace and pinpoint the issue, try one of the following:
           - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/static/server-error-blocks-children" in your browser to investigate the error.
           - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
         Stopping prerender due to instant validation errors."
        `
          )
          expect(result.exitCode).toBe(1)
        }
      })

      test('server error inside boundary - validation suppressed', async ({ browser }) => {
        if (isNextDev) {
          const href = '/suspense-in-root/static/server-error-inside-boundary'
          if (isClientNav) await navigateViaClientNav(browser, href)
          else await openPage(browser, next, href)
          await waitForValidation(await browser.url(), getCliOutputSinceMark)
          await overlay(browser).waitForRedbox()
          const errors = await createRedboxSnapshot(
            overlayBrowser(browser),
            next as unknown as NextInstance
          )
          await expectInlineSnapshot(
            errors,
            `
         {
           "description": "Server component error inside boundary",
           "environmentLabel": "Server",
           "label": "Runtime Error",
           "source": "app/suspense-in-root/static/server-error-inside-boundary/layout.tsx (7:9) @ ServerError
         >  7 |   throw new Error('Server component error inside boundary')
              |         ^",
           "stack": [
             "ServerError app/suspense-in-root/static/server-error-inside-boundary/layout.tsx (7:9)",
           ],
         }
        `
          )
        } else {
          const result = await prerender('/suspense-in-root/static/server-error-inside-boundary')
          await expectInlineSnapshot(
            extractBuildValidationError(result.cliOutput),
            `
         "Error: Route "/suspense-in-root/static/server-error-inside-boundary": Could not validate \`instant\` because the target segment was prevented from rendering, likely due to the following error.
             at ignore-listed frames
         Error: An error occurred while attempting to validate instant UI. This error may be preventing the validation from completing.
             at body (<anonymous>)
             at html (<anonymous>)
             at a (<anonymous>) {
           [cause]: Error: Server component error inside boundary
               at b (app/suspense-in-root/static/server-error-inside-boundary/layout.tsx:7:9)
              5 |
              6 | function ServerError() {
           >  7 |   throw new Error('Server component error inside boundary')
                |         ^
              8 | }
              9 |
             10 | export default async function Layout({ children }: { children: ReactNode }) { {
             digest: '<error-digest>'
           }
         }
         Build-time instant validation failed for route "/suspense-in-root/static/server-error-inside-boundary".
         To get a more detailed stack trace and pinpoint the issue, try one of the following:
           - Start the app in development mode by running \`next dev\`, then open "/suspense-in-root/static/server-error-inside-boundary" in your browser to investigate the error.
           - Rerun the production build with \`next build --debug-prerender\` to generate better stack traces.
         Stopping prerender due to instant validation errors."
        `
          )
          expect(result.exitCode).toBe(1)
        }
      })
    })
  }

  async function navigateViaClientNav(browser: Browser, href: string) {
    await openPage(browser, next, '/suspense-in-root')
    await browser.locator(`[data-link-type="soft"][href="${href}"]`).click()

    await expect
      .poll(() => browser.url(), {
        timeout: 3_000,
        message: 'wait for url to change',
        intervals: [100],
      })
      .toContain(href)
  }
})
