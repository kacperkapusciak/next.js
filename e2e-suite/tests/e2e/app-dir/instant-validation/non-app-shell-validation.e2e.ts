// Ported from test/e2e/app-dir/instant-validation/non-app-shell-validation.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runInstantValidationTests } from './harness.util.ts'
import { registerNonAppShellValidationTests } from './head-and-reporting.util.ts'

// This group covers validation behavior when Partial Prefetching is disabled.
test.describe('instant validation', { skip: forceGate('!deploy') }, () => {
  runInstantValidationTests(
    {
      source: 'test/e2e/app-dir/instant-validation/non-app-shell-validation.test.ts',
      gate: '!partialPrefetchingGlobal',
    },
    (ctx) => {
      registerNonAppShellValidationTests(ctx, ctx.isNextDev ? 'routes' : 'all')
    }
  )
})
