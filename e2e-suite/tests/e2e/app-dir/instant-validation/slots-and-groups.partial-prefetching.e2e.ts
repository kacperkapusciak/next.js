// Ported from test/e2e/app-dir/instant-validation/slots-and-groups.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runInstantValidationTests } from './harness.util.ts'
import {
  registerGroupDepthTests,
  registerParallelSlotTests,
  registerRouteGroupTests,
} from './slots-and-groups.util.ts'

test.describe('instant validation', { skip: forceGate('!deploy') }, () => {
  runInstantValidationTests(
    {
      source: 'test/e2e/app-dir/instant-validation/slots-and-groups.partial-prefetching.test.ts',
      partialPrefetching: true,
    },
    (ctx) => {
      registerParallelSlotTests(ctx)
      if (!ctx.isNextDev) {
        registerRouteGroupTests(ctx)
        registerGroupDepthTests(ctx)
      }
    }
  )
})
