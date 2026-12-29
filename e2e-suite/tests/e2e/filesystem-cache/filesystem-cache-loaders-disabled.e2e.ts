// Ported from test/e2e/filesystem-cache/filesystem-cache-loaders-disabled.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../support/gate.ts'
import { registerFilesystemCacheLoaderTests } from './filesystem-cache.util.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely mutates files in the isolated local fixture after setup.
test.describe('filesystem-caching with cache disabled', { skip: forceGate('!deploy') }, () => {
  registerFilesystemCacheLoaderTests(
    'test/e2e/filesystem-cache/filesystem-cache-loaders-disabled.test.ts',
    false
  )
})
