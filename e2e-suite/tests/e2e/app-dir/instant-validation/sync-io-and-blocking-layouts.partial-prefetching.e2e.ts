// Ported from test/e2e/app-dir/instant-validation/sync-io-and-blocking-layouts.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runInstantValidationTests } from './harness.util.ts'
import { registerBlockingLayoutTests } from './sync-io-and-blocking.util.ts'

// The production entry shares one compile for both groups.
test.describe('instant validation', { skip: forceGate('dev && !deploy') }, () => {
  runInstantValidationTests(
    {
      source:
        'test/e2e/app-dir/instant-validation/sync-io-and-blocking-layouts.partial-prefetching.test.ts',
      partialPrefetching: true,
    },
    registerBlockingLayoutTests
  )
})
