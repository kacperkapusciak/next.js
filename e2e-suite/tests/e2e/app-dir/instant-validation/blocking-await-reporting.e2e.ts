// Ported from test/e2e/app-dir/instant-validation/blocking-await-reporting.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runInstantValidationTests } from './harness.util.ts'
import { registerBlockingAwaitReportingTests } from './head-and-reporting.util.ts'

test.describe('instant validation', { skip: forceGate('!deploy') }, () => {
  runInstantValidationTests(
    { source: 'test/e2e/app-dir/instant-validation/blocking-await-reporting.test.ts' },
    (ctx) => {
      registerBlockingAwaitReportingTests(ctx)
    }
  )
})
