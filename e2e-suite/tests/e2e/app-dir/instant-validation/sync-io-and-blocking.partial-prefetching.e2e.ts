// Ported from test/e2e/app-dir/instant-validation/sync-io-and-blocking.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runInstantValidationTests } from './harness.util.ts'
import { registerBlockingLayoutTests, registerSyncIoTests } from './sync-io-and-blocking.util.ts'

test.describe('instant validation', { skip: forceGate('!deploy') }, () => {
  runInstantValidationTests(
    {
      source:
        'test/e2e/app-dir/instant-validation/sync-io-and-blocking.partial-prefetching.test.ts',
      partialPrefetching: true,
    },
    (ctx) => {
      registerSyncIoTests(ctx)
      if (!ctx.isNextDev) {
        registerBlockingLayoutTests(ctx)
      }
    }
  )
})
