// Ported from test/e2e/app-dir/instant-validation/client.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runInstantValidationTests } from './harness.util.ts'
import { registerClientComponentTests, registerClientErrorTests } from './client.util.ts'

test.describe('instant validation', { skip: forceGate('!deploy') }, () => {
  runInstantValidationTests(
    {
      source: 'test/e2e/app-dir/instant-validation/client.partial-prefetching.test.ts',
      partialPrefetching: true,
    },
    (ctx) => {
      registerClientComponentTests(ctx)
      if (!ctx.isNextDev) {
        registerClientErrorTests(ctx)
      }
    }
  )
})
