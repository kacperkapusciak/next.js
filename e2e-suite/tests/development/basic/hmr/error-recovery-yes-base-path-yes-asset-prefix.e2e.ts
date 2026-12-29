// Ported from test/development/basic/hmr/error-recovery-yes-base-path-yes-asset-prefix.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { runErrorRecoveryHmrTest } from './run-error-recovery-hmr-test.util.ts'

const nextConfig = { basePath: '/docs', assetPrefix: '/asset-prefix' }

test.describe(`HMR - Error Recovery, nextConfig: ${JSON.stringify(nextConfig)}`, () => {
  runErrorRecoveryHmrTest({
    source: 'test/development/basic/hmr/error-recovery-yes-base-path-yes-asset-prefix.test.ts',
    nextConfig,
  })
})
