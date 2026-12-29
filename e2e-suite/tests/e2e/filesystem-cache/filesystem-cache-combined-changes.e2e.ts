// Ported from test/e2e/filesystem-cache/filesystem-cache-combined-changes.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../support/gate.ts'
import { CHANGE_NAMES, setupFilesystemCacheTest } from './filesystem-cache.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely mutates files in the isolated local fixture after setup.
test.describe('filesystem-caching with cache enabled', { skip: forceGate('!deploy') }, () => {
  const { testChangesWhileStopped } = setupFilesystemCacheTest({
    source: 'test/e2e/filesystem-cache/filesystem-cache-combined-changes.test.ts',
    cacheEnabled: true,
    // The fixture is destroyed after this case, so no later restart uses its cache.
    flushCacheOnTeardown: false,
  })

  // Applies every change at once. The app-changes and config-changes suites
  // also test each change on its own.
  testChangesWhileStopped(CHANGE_NAMES)
})
