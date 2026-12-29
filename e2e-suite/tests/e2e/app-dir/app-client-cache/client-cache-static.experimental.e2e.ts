// Ported from test/e2e/app-dir/app-client-cache/client-cache-static.experimental.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerStaticStaleTimeTests } from './client-cache-experimental-static.util.ts'

// Deploy runs these cases in the original suite.
test.describe(
  'app dir client cache semantics (experimental staleTimes)',
  { skip: forceGate('!deploy') },
  () => {
    registerStaticStaleTimeTests(
      'test/e2e/app-dir/app-client-cache/client-cache-static.experimental.test.ts'
    )
  }
)
