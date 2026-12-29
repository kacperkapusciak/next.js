// Ported from test/e2e/app-dir/instant-validation/app-shell-validation-navigation-stages.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runInstantValidationTests } from './harness.util.ts'
import { registerAppShellValidationTests } from './app-shell-validation.util.ts'

// The production entry shares one compile across all app shell cases.
test.describe('instant validation', { skip: forceGate('dev && !deploy') }, () => {
  runInstantValidationTests(
    {
      source:
        'test/e2e/app-dir/instant-validation/app-shell-validation-navigation-stages.partial-prefetching.test.ts',
      partialPrefetching: true,
    },
    (ctx) => {
      registerAppShellValidationTests(ctx, 'navigation-stages')
    }
  )
})
