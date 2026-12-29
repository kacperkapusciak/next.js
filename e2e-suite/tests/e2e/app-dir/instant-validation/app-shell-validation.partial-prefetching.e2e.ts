// Ported from test/e2e/app-dir/instant-validation/app-shell-validation.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runInstantValidationTests } from './harness.util.ts'
import { registerAppShellValidationTests } from './app-shell-validation.util.ts'

test.describe('instant validation', { skip: forceGate('!deploy') }, () => {
  runInstantValidationTests(
    {
      source:
        'test/e2e/app-dir/instant-validation/app-shell-validation.partial-prefetching.test.ts',
      partialPrefetching: true,
    },
    (ctx) => {
      registerAppShellValidationTests(ctx, ctx.isNextDev ? 'simple-shells' : 'all')
    }
  )
})
