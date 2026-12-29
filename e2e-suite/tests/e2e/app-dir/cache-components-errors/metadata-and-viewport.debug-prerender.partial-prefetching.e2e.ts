// Ported from test/e2e/app-dir/cache-components-errors/metadata-and-viewport.debug-prerender.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runCacheComponentsErrorsTests } from './shared.util.ts'
import { registerMetadataAndViewportTests } from './metadata-and-viewport.util.ts'

const source =
  'test/e2e/app-dir/cache-components-errors/metadata-and-viewport.debug-prerender.partial-prefetching.test.ts'

// This variant runs local builds with --debug-prerender.
test.describe('Cache Components Errors', { skip: forceGate('start') }, () => {
  runCacheComponentsErrorsTests(registerMetadataAndViewportTests, {
    source,
    prerenderVariant: 'debug',
    hostEnv: { __NEXT_PARTIAL_PREFETCHING: 'true' },
  })
})
