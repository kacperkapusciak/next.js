// Ported from test/e2e/app-dir/instant-validation/slots-and-groups-route-groups.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runInstantValidationTests } from './harness.util.ts'
import { registerRouteGroupTests } from './slots-and-groups.util.ts'

// The production entry shares one compile for all slot and group cases.
test.describe('instant validation', { skip: forceGate('dev && !deploy') }, () => {
  runInstantValidationTests(
    {
      source:
        'test/e2e/app-dir/instant-validation/slots-and-groups-route-groups.partial-prefetching.test.ts',
      partialPrefetching: true,
    },
    registerRouteGroupTests
  )
})
