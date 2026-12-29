// Ported from test/e2e/app-dir/instant-validation/non-app-shell-validation-short-expire-cache.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runInstantValidationTests } from './harness.util.ts'
import { registerNonAppShellValidationTests } from './head-and-reporting.util.ts'

// The production entry shares one compile across the non-app shell cases.
test.describe('instant validation', { skip: forceGate('dev && !deploy') }, () => {
  runInstantValidationTests(
    {
      source:
        'test/e2e/app-dir/instant-validation/non-app-shell-validation-short-expire-cache.test.ts',
      gate: '!partialPrefetchingGlobal',
    },
    (ctx) => {
      registerNonAppShellValidationTests(ctx, 'short-expire-cache')
    }
  )
})
