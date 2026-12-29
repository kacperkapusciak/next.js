// Ported from test/e2e/app-dir/segment-cache/prefetch-runtime/prefetch-runtime-cache.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../../support/gate.ts'
import {
  registerCacheAndErrorTests,
  setupRuntimePrefetch,
} from '../prefetch-runtime-helpers.util.ts'

// Deploy runs these cases in the original suite.
// @force-gate start
test.describe('runtime prefetching', { skip: forceGate('start') }, () => {
  registerCacheAndErrorTests(
    setupRuntimePrefetch(
      'test/e2e/app-dir/segment-cache/prefetch-runtime/prefetch-runtime-cache.test.ts'
    )
  )
})
