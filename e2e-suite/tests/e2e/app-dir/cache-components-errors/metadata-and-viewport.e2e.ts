// Ported from test/e2e/app-dir/cache-components-errors/metadata-and-viewport.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runCacheComponentsErrorsTests } from './shared.util.ts'
import { registerMetadataAndViewportTests } from './metadata-and-viewport.util.ts'

const source = 'test/e2e/app-dir/cache-components-errors/metadata-and-viewport.test.ts'

// These tests run local builds to inspect prerender error diagnostics.
test.describe('Cache Components Errors', { skip: forceGate('!deploy') }, () => {
  runCacheComponentsErrorsTests(registerMetadataAndViewportTests, {
    source,
    prerenderVariant: 'standard',
  })
})
