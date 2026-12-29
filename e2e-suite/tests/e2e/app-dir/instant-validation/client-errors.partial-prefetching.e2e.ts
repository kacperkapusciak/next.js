// Ported from test/e2e/app-dir/instant-validation/client-errors.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runInstantValidationTests } from './harness.util.ts'
import { registerClientErrorTests } from './client.util.ts'

// The production entry shares one compile with the client component cases.
test.describe('instant validation', { skip: forceGate('dev && !deploy') }, () => {
  runInstantValidationTests(
    {
      source: 'test/e2e/app-dir/instant-validation/client-errors.partial-prefetching.test.ts',
      partialPrefetching: true,
    },
    registerClientErrorTests
  )
})
