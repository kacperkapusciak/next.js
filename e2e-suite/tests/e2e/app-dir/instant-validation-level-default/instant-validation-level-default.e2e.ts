// Ported from test/e2e/app-dir/instant-validation-level-default/instant-validation-level-default.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'
import {
  expectBuildValidationSkipped,
  setupInstantValidation,
} from './instant-validation-level.util.ts'

// This fixture intentionally omits `experimental.instantInsights` from
// next.config.ts. It pins the framework default for `validationLevel` —
// the framework should resolve the default to `'warning'`, which means
// implicit validation fires on bare pages in dev. If the framework default
// ever changes, this test should fail, alerting whoever changes it.
//
// For exhaustive coverage of explicit levels and per-segment overrides,
// see the sibling `instant-validation-level-{warning,manual-warning,error,
// manual-error}` fixtures.
test.describe('instant validation - default level', { skip: forceGate('!deploy') }, () => {
  if (!isNextDev && !isTurbopack) {
    test.skip('TODO: snapshot tests for webpack', () => {})
    return
  }

  const { next, getInstantInsight, prerender } = setupInstantValidation(
    'test/e2e/app-dir/instant-validation-level-default/instant-validation-level-default.test.ts'
  )

  if (isNextDev) {
    test.describe('dev', () => {
      test('bare page: framework default matches `warning`, implicit validation fires', async ({
        browser,
      }) => {
        await openPage(browser, next, '/bare')
        await expectInlineSnapshot(
          await getInstantInsight(browser),
          `
         {
           "description": "Next.js encountered uncached data during a navigation.",
           "environmentLabel": "Server",
           "label": "Instant",
           "source": "app/bare/page.tsx (10:19) @ Page
         > 10 |   await connection()
              |                   ^",
           "stack": [
             "Page app/bare/page.tsx (10:19)",
           ],
         }
        `
        )
      })

      test('explicit-false page: per-segment opt-out still works under default', async ({
        browser,
      }) => {
        await openPage(browser, next, '/explicit-false')
        await browser.locator('main').waitFor({ timeout: 5_000 })
        await overlay(browser).waitForNoErrorToast({ waitInMs: 500 })
      })
    })
  } else {
    test.describe('build', () => {
      test('bare page: framework default is dev-only, build skips validation', async () => {
        const result = await prerender('/bare')
        expectBuildValidationSkipped(result)
      })

      test('explicit-false page: per-segment opt-out keeps build clean', async () => {
        const result = await prerender('/explicit-false')
        expectBuildValidationSkipped(result)
      })
    })
  }
})
