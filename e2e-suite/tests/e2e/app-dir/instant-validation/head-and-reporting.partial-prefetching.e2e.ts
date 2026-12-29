// Ported from test/e2e/app-dir/instant-validation/head-and-reporting.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runInstantValidationTests } from './harness.util.ts'
import { registerHeadAndReportingTests } from './head-and-reporting.util.ts'

test.describe('instant validation', { skip: forceGate('!deploy') }, () => {
  runInstantValidationTests(
    {
      source: 'test/e2e/app-dir/instant-validation/head-and-reporting.partial-prefetching.test.ts',
      partialPrefetching: true,
    },
    (ctx) => {
      // Share the compile build across both groups outside dev.
      registerHeadAndReportingTests(ctx, ctx.isNextDev ? 'prefetch' : 'all')
    }
  )
})
