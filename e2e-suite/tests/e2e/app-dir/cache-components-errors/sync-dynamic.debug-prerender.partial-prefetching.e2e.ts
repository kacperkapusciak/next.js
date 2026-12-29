// Ported from test/e2e/app-dir/cache-components-errors/sync-dynamic.debug-prerender.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runCacheComponentsErrorsTests } from './shared.util.ts'
import { registerDynamicRootAndBoundaryTests } from './dynamic-root-and-boundary.util.ts'
import { registerSyncDynamicTests } from './sync-dynamic.util.ts'

const source =
  'test/e2e/app-dir/cache-components-errors/sync-dynamic.debug-prerender.partial-prefetching.test.ts'

// Registers two section groups in one entry: dynamic-root-and-boundary is too
// small to justify its own CI test file (per-file server boot and, in start
// mode, build costs).
// These tests inspect diagnostics from a local production debug build.
test.describe('Cache Components Errors', { skip: forceGate('start') }, () => {
  runCacheComponentsErrorsTests(
    (ctx) => {
      registerDynamicRootAndBoundaryTests(ctx)
      registerSyncDynamicTests(ctx)
    },
    { source, prerenderVariant: 'debug', hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' } }
  )
})
