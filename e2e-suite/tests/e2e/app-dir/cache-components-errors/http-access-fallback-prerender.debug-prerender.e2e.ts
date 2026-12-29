// Ported from test/e2e/app-dir/cache-components-errors/http-access-fallback-prerender.debug-prerender.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runHttpAccessFallbackPrerenderTests } from './http-access-fallback-prerender.util.ts'

const source =
  'test/e2e/app-dir/cache-components-errors/http-access-fallback-prerender.debug-prerender.test.ts'

// These tests inspect diagnostics from a local production debug build.
test.describe(
  'Cache Components HTTP Access Fallback Prerender',
  { skip: forceGate('start') },
  () => {
    runHttpAccessFallbackPrerenderTests(source, 'debug')
  }
)
