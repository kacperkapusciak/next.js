// Ported from test/e2e/app-dir/ensure-static-navigation/ensure-static-navigation-client-holes.partial-prefetching.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerEnsureStaticNavigationTests } from './ensure-static-navigation.util.ts'

// We skip webpack because the stack traces vary across bundlers.
// We skip deploy, because build-time tests rely on CLI output and
// manually prerendering pages, which is not supported in deploy mode.
test.describe('ensureStatic = "navigation"', { skip: forceGate('turbopack && !deploy') }, () => {
  registerEnsureStaticNavigationTests({
    source:
      'test/e2e/app-dir/ensure-static-navigation/ensure-static-navigation-client-holes.partial-prefetching.test.ts',
    group: 'client-holes',
    partialPrefetching: true,
  })
})
